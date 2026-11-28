"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { supabaseBrowser } from "@/lib/supabase/client";
import { bootstrapSessionAction } from "@/app/actions/auth";

const TIMEOUT_MS = 15_000;

/**
 * หน้า /sso/callback (SSO-Aivora ขั้นที่ 4–5, 7)
 * 1) อ่าน sso_ticket แล้ว "ลบออกจาก URL ทันที" ก่อน await ตัวแรก (ตั๋วใช้ได้ครั้งเดียว อายุ 60 วินาที)
 * 2) ส่งตั๋วไปแลกที่ server (/api/sso/exchange)
 * 3) เก็บ tokens ไว้ในหน่วยความจำ — ถ้า setSession ล้ม retry เฉพาะ setSession ห้ามแลกตั๋วใหม่
 * 4) หลัง setSession เรียก bootstrap "ตรง ๆ" ไม่พึ่ง onAuthStateChange
 * 5) ห้ามหมุนค้างเงียบ ๆ: timeout 15 วินาที + ข้อความจริง + ปุ่มลองใหม่ + console.info ทุก checkpoint
 */
export function SsoCallback({ t }: { t: Dict }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [stage, setStage] = useState<"exchange" | "session" | "bootstrap">("exchange");
  const tokens = useRef<{ access_token: string; refresh_token: string } | null>(null);
  const needsRole = useRef(false);
  const started = useRef(false);
  const done = useRef(false);
  const timer = useRef<number | null>(null);

  const fail = useCallback((code: string) => {
    if (done.current) return;
    console.info("[sso] failed:", code);
    setError(code);
  }, []);

  const armTimeout = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => fail("err_sso_timeout"), TIMEOUT_MS);
  }, [fail]);

  const finish = useCallback(async () => {
    const tk = tokens.current;
    if (!tk) return fail("err_sso_failed");
    setStage("session");
    const sb = supabaseBrowser();
    let lastErr: string | null = null;
    for (let i = 0; i < 3; i++) {
      const { data, error: e } = await sb.auth.setSession(tk);
      if (!e && data.session) {
        console.info("[sso] 3/6 setSession ok, user:", data.session.user.id);
        lastErr = null;
        break;
      }
      lastErr = e?.message ?? "no_session";
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
    if (lastErr) return fail("err_sso_session");
    setStage("bootstrap");
    console.info("[sso] 4/6 bootstrap start");
    try {
      const r = await bootstrapSessionAction();
      console.info("[sso] 5/6 profile ready, needsRole:", r.needsRole);
      needsRole.current = r.needsRole;
    } catch (e) {
      console.info("[sso] bootstrap error:", (e as Error)?.message);
      return fail("err_sso_failed");
    }
    done.current = true;
    if (timer.current) window.clearTimeout(timer.current);
    console.info("[sso] 6/6 done");
    router.replace(needsRole.current ? "/welcome" : "/");
    router.refresh();
  }, [fail, router]);

  const run = useCallback(async () => {
    const url = new URL(window.location.href);
    const ticket = url.searchParams.get("sso_ticket");
    if (!ticket) return fail("err_sso_no_ticket");
    console.info("[sso] 1/6 ticket found");
    // ลบตั๋วออกจาก URL ทันที (ก่อน await ตัวแรก) — refresh แล้วจะไม่ได้ invalid_ticket
    url.searchParams.delete("sso_ticket");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    armTimeout();
    try {
      const res = await fetch("/api/sso/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket }) });
      const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; needs_role?: boolean; error?: string };
      if (!res.ok || !body.access_token || !body.refresh_token) {
        console.info("[sso] exchange rejected:", res.status, body.error);
        return fail(res.status === 401 || res.status === 400 ? "err_sso_ticket" : res.status === 403 ? "err_sso_app" : res.status === 502 ? "err_sso_hub" : "err_sso_failed");
      }
      console.info("[sso] 2/6 ticket exchanged");
      tokens.current = { access_token: body.access_token, refresh_token: body.refresh_token };
      setCanRetry(true);
      await finish();
    } catch (e) {
      console.info("[sso] exchange error:", (e as Error)?.message);
      fail("err_sso_failed");
    }
  }, [armTimeout, fail, finish]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [run]);

  async function retrySession() {
    setError(null);
    armTimeout();
    await finish(); // retry เฉพาะ setSession + bootstrap ห้ามแลกตั๋วซ้ำ
  }

  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-4 text-center">
      <div className="card w-full p-8">
        {!error ? (
          <>
            <span className="ns-spinner mx-auto block size-9 text-primary" aria-hidden />
            <h1 className="mt-5 font-display text-2xl font-semibold" data-testid="sso-status">{t.ssoSigningIn}</h1>
            <p className="mt-1 text-sm text-muted">{stage === "exchange" ? t.ssoStepExchange : stage === "session" ? t.ssoStepSession : t.ssoStepBootstrap}</p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-semibold text-danger" role="alert" data-testid="sso-error">{errorText(error, t)}</h1>
            <div className="mt-6 flex flex-col gap-2">
              {canRetry && (error === "err_sso_session" || error === "err_sso_timeout" || error === "err_sso_failed") && (
                <button onClick={() => void retrySession()} className="btn btn-primary" data-testid="sso-retry">{t.retry}</button>
              )}
              <Link href="/login" className="btn btn-ghost">{t.ssoBackToLogin}</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
