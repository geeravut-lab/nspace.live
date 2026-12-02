"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { canRefreshOn, liveTopicsFor, nextDelay } from "@/lib/live/policy";

const BASE_MS = 12_000;

/** Live sync: ฐานข้อมูลส่ง ping (ไม่มีข้อมูล) → หน้าที่เปิดอยู่ router.refresh() ด้วยสิทธิ์ของผู้ใช้เอง; socket ไม่ได้ → ถามลายนิ้วมือ /api/live */
export function LiveSync({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; });

  useEffect(() => {
    // NEXT_PUBLIC_LIVE_REALTIME=0 ปิดเฉพาะชั้น socket (ไม่ subscribe) — ยังถามลายนิ้วมือ /api/live ตามเอกสาร; ใช้กับ build ของชุดทดสอบเพื่อลดโหลดฐานข้อมูล
    const socketEnabled = process.env.NEXT_PUBLIC_LIVE_REALTIME !== "0";
    let stopped = false;
    let timer: number | null = null;
    let refreshTimer: number | null = null;
    let socketOk = false;
    const mark = () => { document.documentElement.dataset.live = socketOk ? "socket" : "poll"; };
    let baseline: string | null = null;
    let quiet = 0;

    const typing = () => {
      const a = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
      return Boolean(a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["checkbox", "radio", "button", "submit"].includes(a.type))) && a.value && a.value.length > 0);
    };
    const refreshSoon = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(function go() {
        if (stopped) return;
        if (document.visibilityState === "hidden") return;
        if (!canRefreshOn(pathRef.current) || typing()) { refreshTimer = window.setTimeout(go, 3000); return; }
        router.refresh();
      }, 300);
    };

    async function poll() {
      if (stopped) return;
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (r.status === 401) return; // ออกจากระบบแล้ว หยุดถาม
        const { t } = (await r.json()) as { t: string };
        if (baseline === null) baseline = t; // ครั้งแรกเป็นแค่ baseline
        else if (t !== baseline) {
          if (typing()) { /* คง baseline เดิม แล้วถามใหม่เร็ว ๆ */ } else { baseline = t; quiet = 0; refreshSoon(); }
        } else quiet++;
      } catch { /* เครือข่ายหลุด: ลองรอบหน้า */ }
      schedule();
    }
    function schedule() {
      if (stopped) return;
      timer = window.setTimeout(poll, socketOk ? 20_000 : nextDelay(BASE_MS, quiet, document.visibilityState === "hidden"));
    }

    let supabase: ReturnType<typeof createClient> | null = null;
    let tokenTimer: number | null = null;
    async function connect() {
      try {
        const res = await fetch("/api/live/token", { cache: "no-store" });
        if (!res.ok) return;
        const { token } = (await res.json()) as { token: string };
        supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
        supabase.realtime.setAuth(token);
        const topics = liveTopicsFor(pathRef.current, { userId, isAdmin });
        let ready = 0;
        for (const topic of topics) {
          supabase.channel(topic, { config: { private: true } })
            .on("broadcast", { event: "ping" }, () => { quiet = 0; refreshSoon(); })
            .subscribe((status) => {
              if (status === "SUBSCRIBED") { ready++; if (ready === topics.length) { socketOk = true; mark(); void poll(); /* ตามให้ทันครั้งเดียว */ } }
              else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") { socketOk = false; mark(); }
            });
        }
        tokenTimer = window.setInterval(async () => {
          try { const r = await fetch("/api/live/token", { cache: "no-store" }); if (r.ok) supabase?.realtime.setAuth(((await r.json()) as { token: string }).token); } catch {}
        }, 45 * 60_000);
      } catch { socketOk = false; }
    }

    const wake = () => { if (document.visibilityState === "visible") { if (timer) window.clearTimeout(timer); void poll(); } };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    mark();
    if (socketEnabled) void connect();
    void poll(); // baseline ทันที (ไม่รอรอบแรก) — ครั้งแรกเป็นแค่ baseline ไม่ refresh
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      if (tokenTimer) window.clearInterval(tokenTimer);
      delete document.documentElement.dataset.live;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      void supabase?.removeAllChannels();
    };
  }, [userId, isAdmin, router]);
  return null;
}
