"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * ตัวบอก "กำลังทำงาน" ทั่วแอป (ข้อ 10 ของเจ้าของ)
 * - กดปุ่ม/ลิงก์/เมนูใด ๆ → องค์ประกอบนั้นได้ data-busy="true" (spinner ทับ + กดซ้ำไม่ได้ ดู globals.css)
 * - งานเสร็จ = คำขอ fetch ที่เกิดหลังการกดจบครบ (server action / RSC) หรือหน้าเปลี่ยนแล้ว
 * - ไม่มีคำขอเกิดใน 350ms (งานฝั่งหน้าจอล้วน) = ปลดทันที
 * - นานกว่า 600ms → แถบโหลดบนสุด + ม่านบาง ๆ พร้อมสัญลักษณ์ NSpace กันกดทะลุ
 * - นานกว่า 15 วินาที → ปลด + บอกผู้ใช้ (ไม่หมุนค้าง)
 * - ข้ามองค์ประกอบที่มี data-nobusy
 */
const CLICKABLE = 'button, a[href], [role="button"], [role="menuitem"], input[type="submit"], summary';
const START_GRACE_MS = 350;
const OVERLAY_AFTER_MS = 600;
const TIMEOUT_MS = 15_000;

type W = Window & { __nsFetchPatched?: boolean; __nsInflight?: number };

export function BusyFeedback({ markUrl, longText }: { markUrl: string; longText: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const state = useRef({ el: null as HTMLElement | null, sawRequest: false, navigating: false, timers: [] as number[] });

  // นับคำขอที่กำลังวิ่ง (ไม่นับ prefetch)
  useEffect(() => {
    const w = window as W;
    if (w.__nsFetchPatched) return;
    w.__nsFetchPatched = true;
    w.__nsInflight = 0;
    const orig = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      const prefetch = h.has("next-router-prefetch") || h.get("purpose") === "prefetch";
      if (!prefetch) {
        w.__nsInflight = (w.__nsInflight ?? 0) + 1;
        window.dispatchEvent(new Event("ns:fetch-start"));
      }
      try {
        return await orig(input, init);
      } finally {
        if (!prefetch) {
          w.__nsInflight = Math.max(0, (w.__nsInflight ?? 1) - 1);
          window.dispatchEvent(new Event("ns:fetch-end"));
        }
      }
    };
  }, []);

  function clear() {
    const s = state.current;
    s.timers.forEach((t) => window.clearTimeout(t));
    s.timers = [];
    if (s.el) {
      s.el.removeAttribute("data-busy");
      s.el.removeAttribute("aria-busy");
    }
    s.el = null;
    s.sawRequest = false;
    s.navigating = false;
    setBusy(false);
    setOverlay(false);
  }

  function start(el: HTMLElement | null, navigating: boolean) {
    clear();
    const s = state.current;
    s.el = el;
    s.navigating = navigating;
    if (el) {
      el.setAttribute("data-busy", "true");
      el.setAttribute("aria-busy", "true");
    }
    setBusy(true);
    s.timers.push(
      window.setTimeout(() => {
        if (!s.sawRequest && !s.navigating) clear();
      }, START_GRACE_MS),
      window.setTimeout(() => setOverlay(true), OVERLAY_AFTER_MS),
      window.setTimeout(() => {
        clear();
        setToast(longText);
        window.setTimeout(() => setToast(null), 5000);
      }, TIMEOUT_MS),
    );
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as HTMLElement | null)?.closest?.(CLICKABLE) as HTMLElement | null;
      if (!el || el.closest("[data-nobusy]") || el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") return;
      if (el.getAttribute("data-busy") === "true") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      let navigating = false;
      if (el instanceof HTMLAnchorElement) {
        const href = el.getAttribute("href") ?? "";
        if (!href || href.startsWith("#") || el.target === "_blank" || el.hasAttribute("download")) return;
        const url = new URL(el.href, location.href);
        if (url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.search === location.search) return;
        navigating = true;
      }
      start(el, navigating);
    };
    const onSubmit = (e: SubmitEvent) => {
      const btn = (e.submitter as HTMLElement | null) ?? (e.target as HTMLFormElement).querySelector<HTMLElement>('[type="submit"], button:not([type])');
      if (btn?.closest("[data-nobusy]")) return;
      // ฟอร์มธรรมดา (ไม่ใช่ server action) จะเปลี่ยนหน้าทั้งหน้า → ถือเป็นการนำทาง
      const form = e.target as HTMLFormElement;
      const native = !(form.getAttribute("action") ?? "").startsWith("javascript:") && !!form.getAttribute("action");
      if (state.current.el !== btn) start(btn ?? null, native);
      else if (native) state.current.navigating = true;
    };
    const onFetchStart = () => {
      if (state.current.el || busy) state.current.sawRequest = true;
    };
    const onFetchEnd = () => {
      const s = state.current;
      const w = window as W;
      if (s.sawRequest && !s.navigating && (w.__nsInflight ?? 0) === 0) window.setTimeout(() => ((w.__nsInflight ?? 0) === 0 ? clear() : null), 60);
    };
    const onNavigate = (e: Event) => {
      const href = (e as CustomEvent<string>).detail;
      // กดเมนูของหน้าที่เปิดอยู่ซ้ำ (เช่นจากแผ่น "เพิ่มเติม") = ไม่มีการเปลี่ยนหน้า → ห้ามเปิดสถานะ busy ไม่งั้นค้างจนหมดเวลา
      const to = new URL(href, location.href);
      if (to.pathname === location.pathname && to.search === location.search) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      start(null, true);
      router.push(href);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("ns:fetch-start", onFetchStart);
    window.addEventListener("ns:fetch-end", onFetchEnd);
    window.addEventListener("ns:navigate", onNavigate);
    window.addEventListener("pageshow", clear);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("ns:fetch-start", onFetchStart);
      window.removeEventListener("ns:fetch-end", onFetchEnd);
      window.removeEventListener("ns:navigate", onNavigate);
      window.removeEventListener("pageshow", clear);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, router]);

  // หน้าเปลี่ยนแล้ว = งานนำทางเสร็จ
  useEffect(() => {
    if (state.current.navigating) clear();
  }, [pathname, search]);

  return (
    <>
      <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden transition-opacity ${busy ? "opacity-100" : "opacity-0"}`}>
        <div className="ns-progress gold-bg h-full w-2/5" />
      </div>
      {overlay && (
        <div data-testid="busy-overlay" role="status" aria-live="polite" className="fixed inset-0 z-[65] grid cursor-progress place-items-center bg-bg/35" style={{ animation: "ns-fade-in .2s" }}>
          <div className="grid size-20 place-items-center rounded-3xl bg-navy shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={markUrl} alt="" className="h-11 w-auto" style={{ animation: "ns-pulse-mark 1.2s ease-in-out infinite" }} />
          </div>
        </div>
      )}
      {toast && (
        <div role="alert" className="fixed inset-x-4 bottom-24 z-[80] mx-auto max-w-md rounded-2xl bg-navy px-4 py-3 text-center text-sm text-on-navy shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </>
  );
}
