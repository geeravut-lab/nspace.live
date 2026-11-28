"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { disconnectLineAction, lineStatusAction, saveNotificationPrefsAction, startLineLinkAction } from "@/app/actions/line";

type Props = { t: Dict; lang: "th" | "en"; available: boolean; basicId: string | null; status: "pending" | "active" | "stopped" | null; lastError: string | null; prefs: { transactional: boolean; reminders: boolean } };
type Code = { code: string; basicId: string | null; expiresAt: string };
const KEY = "ns_line_code";

function readStored(): Code | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Code | null;
    return c && typeof c.code === "string" && new Date(c.expiresAt).getTime() > Date.now() + 30_000 ? c : null;
  } catch { return null; }
}
const at = (id: string | null) => (id ? (id.startsWith("@") ? id : `@${id}`) : null);

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4" data-testid={`line-step-${n}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold text-lg font-bold text-navy" aria-hidden>{n}</span>
      <div className="min-w-0 flex-1"><h3 className="pt-1.5 text-lg font-semibold">{title}</h3>{children}</div>
    </li>
  );
}

export function LineConnect({ t, lang, available, basicId, status, lastError, prefs }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [code, setCode] = useState<Code | null>(null);
  const [copied, setCopied] = useState(false);
  const [tx, setTx] = useState(prefs.transactional);
  const [rem, setRem] = useState(prefs.reminders);
  const [error, setError] = useState<string | null>(null);
  const issuing = useRef(false);

  const issue = useCallback(() => {
    if (issuing.current) return;
    issuing.current = true;
    start(async () => {
      const r = await startLineLinkAction();
      issuing.current = false;
      if (!r.ok) return setError(errorText(r.code, t));
      const c = { code: r.code, basicId: r.basicId, expiresAt: r.expiresAt };
      try { sessionStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ไม่มี storage = แสดงอย่างเดียว */ }
      setError(null); setCopied(false); setCode(c);
    });
  }, [t]);

  // เปิดหน้าแล้วแสดงรหัสทันที (ใช้รหัสเดิมที่ยังไม่หมดอายุในแท็บนี้ ไม่ออกใหม่ทุกครั้งที่รีโหลด)
  useEffect(() => {
    if (!available || status === "active") return;
    void Promise.resolve().then(() => {
      const stored = readStored();
      if (stored) setCode(stored); else issue();
    });
  }, [available, status, issue]);

  // ขั้นที่ 4: ตรวจสถานะทุก 3 วินาที — เชื่อมแล้วหน้านี้เปลี่ยนเอง
  useEffect(() => {
    if (!available || status === "active" || !code) return;
    const id = setInterval(async () => {
      const r = await lineStatusAction();
      if (r.ok && r.status === "active") { try { sessionStorage.removeItem(KEY); } catch { /* ok */ } router.refresh(); }
    }, 3000);
    return () => clearInterval(id);
  }, [available, status, code, router]);

  const unlink = () => start(async () => { const r = await disconnectLineAction(); if (!r.ok) return setError(errorText(r.code, t)); setCode(null); setError(null); try { sessionStorage.removeItem(KEY); } catch { /* ok */ } router.refresh(); });
  const savePrefs = (nextTx: boolean, nextRem: boolean) => { setTx(nextTx); setRem(nextRem); start(async () => { const r = await saveNotificationPrefsAction({ transactional: nextTx, reminders: nextRem }); if (!r.ok) setError(errorText(r.code, t)); }); };
  const copy = async () => { if (!code) return; try { await navigator.clipboard.writeText(code.code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError(t.al_copy_failed); } };

  const oa = at(code?.basicId ?? basicId);
  const addFriend = oa ? `https://line.me/R/ti/p/${encodeURIComponent(oa)}` : null;
  const sendCode = oa && code ? `https://line.me/R/oaMessage/${encodeURIComponent(oa)}/?${encodeURIComponent(code.code)}` : null;
  const label = status === "active" ? t.al_status_active : status === "pending" ? t.al_status_pending : status === "stopped" ? t.al_status_stopped : t.al_status_none;
  const expires = code ? new Date(code.expiresAt).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }) : "";
  const btnBase = "mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl px-4 text-base font-semibold underline";

  return (
    <div className="space-y-6" data-testid="line-connect">
      <section className="card p-5 md:p-6">
        <h2 className="text-2xl font-semibold">{t.al_card_title}</h2>
        <p className="mt-1 text-sm text-muted">LINE: <b className="text-ink" data-testid="line-status">{label}</b></p>
        {status === "stopped" && lastError && <p className="mt-1 text-sm text-warning">{t.al_stopped_why}: {lastError}</p>}
        {!available ? <p className="mt-3 text-sm text-muted" data-testid="line-unavailable">{t.al_unavailable}</p> : status === "active" ? (
          <div className="mt-4">
            <p className="rounded-2xl bg-success/10 p-4 text-success" data-testid="line-connected">{t.al_connected_desc}</p>
            <button type="button" className="btn btn-outline mt-4 min-h-11" disabled={pending} onClick={unlink} data-testid="line-disconnect">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.al_disconnect}</button>
          </div>
        ) : (
          <>
            <ol className="mt-5 space-y-6" data-testid="line-steps">
              <Step n={1} title={t.al_s1_title}>
                <div className="mt-3 rounded-3xl border-2 border-dashed border-primary bg-primary-soft px-4 py-7 text-center font-mono text-3xl font-bold tracking-[0.35em] text-ink" data-testid="line-code" aria-live="polite">
                  {code ? code.code : <span className="inline-flex items-center gap-2 text-base font-normal tracking-normal text-muted"><span className="ns-spinner size-5" aria-hidden />{t.al_making}</span>}
                </div>
                <button type="button" onClick={copy} disabled={!code} className="mx-auto mt-3 block min-h-11 px-4 text-lg font-semibold text-primary underline" data-testid="line-copy">{copied ? t.al_copied : t.al_copy}</button>
                {code && <p className="mt-3 text-sm text-muted" data-testid="line-expires">{t.al_expires} {expires}</p>}
              </Step>
              <Step n={2} title={t.al_s2_title}>
                {addFriend ? <a href={addFriend} target="_blank" rel="noopener noreferrer" className={`${btnBase} border-2 border-line text-primary hover:bg-surface-2`} data-testid="line-add-friend">{t.al_s2_btn}</a> : <p className="mt-2 text-sm text-muted">{t.al_no_basic}</p>}
              </Step>
              <Step n={3} title={t.al_s3_title}>
                {sendCode ? <a href={sendCode} target="_blank" rel="noopener noreferrer" className={`${btnBase} bg-primary text-on-primary hover:opacity-90`} data-testid="line-send-code">{t.al_s3_btn}</a> : <p className="mt-2 text-sm text-muted">{code ? t.al_no_basic : ""}</p>}
              </Step>
              <Step n={4} title={t.al_s4_title}>
                <p className="mt-2 flex items-start gap-3 text-lg text-muted" data-testid="line-waiting"><span className="ns-spinner mt-1 size-6 shrink-0 text-primary" aria-hidden /><span>{t.al_s4_desc}</span></p>
              </Step>
            </ol>
            <details className="mt-6 text-lg" data-testid="line-noreply">
              <summary className="min-h-11 cursor-pointer py-2">{t.al_noreply}</summary>
              <ul className="mt-1 list-disc space-y-1 pl-6 text-sm text-muted"><li>{t.al_noreply_1}</li><li>{t.al_noreply_2}</li><li>{t.al_noreply_3}</li></ul>
            </details>
            <button type="button" className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-line text-lg font-semibold text-primary hover:bg-surface-2" disabled={pending} onClick={() => { try { sessionStorage.removeItem(KEY); } catch { /* ok */ } setCode(null); issue(); }} data-testid="line-start">
              {pending && <span className="ns-spinner size-5" aria-hidden />}{t.al_new_code}
            </button>
          </>
        )}
        {error && <p role="note" className="mt-3 text-sm text-danger" data-testid="line-error">{error}</p>}
      </section>
      <section className="card p-5 md:p-6">
        <h2 className="font-semibold">{t.al_prefs}</h2>
        <label className="mt-3 flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" checked={tx} onChange={(e) => savePrefs(e.target.checked, rem)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" data-testid="pref-tx" />{t.al_pref_tx}</label>
        <label className="mt-1 flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" checked={rem} onChange={(e) => savePrefs(tx, e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" data-testid="pref-rem" />{t.al_pref_rem}</label>
        <p className="mt-3 text-xs text-muted">{t.al_privacy}</p>
      </section>
    </div>
  );
}
