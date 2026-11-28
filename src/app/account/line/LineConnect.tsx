"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { disconnectLineAction, saveNotificationPrefsAction, startLineLinkAction } from "@/app/actions/line";

type Props = { t: Dict; available: boolean; basicId: string | null; status: "pending" | "active" | "stopped" | null; lastError: string | null; prefs: { transactional: boolean; reminders: boolean } };

export function LineConnect({ t, available, basicId, status, lastError, prefs }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [code, setCode] = useState<{ code: string; basicId: string | null } | null>(null);
  const [tx, setTx] = useState(prefs.transactional);
  const [rem, setRem] = useState(prefs.reminders);
  const [error, setError] = useState<string | null>(null);
  const oa = (id: string | null) => (id ? `https://line.me/R/ti/p/${encodeURIComponent(id.startsWith("@") ? id : "@" + id)}` : null);

  const begin = () => start(async () => {
    const r = await startLineLinkAction();
    if (!r.ok) return setError(errorText(r.code, t));
    setError(null); setCode({ code: r.code, basicId: r.basicId });
    router.refresh();
  });
  const unlink = () => start(async () => { const r = await disconnectLineAction(); if (!r.ok) return setError(errorText(r.code, t)); setCode(null); setError(null); router.refresh(); });
  const savePrefs = (nextTx: boolean, nextRem: boolean) => { setTx(nextTx); setRem(nextRem); start(async () => { const r = await saveNotificationPrefsAction({ transactional: nextTx, reminders: nextRem }); if (!r.ok) setError(errorText(r.code, t)); }); };

  const label = status === "active" ? t.al_status_active : status === "pending" ? t.al_status_pending : status === "stopped" ? t.al_status_stopped : t.al_status_none;
  const link = oa(code?.basicId ?? basicId);
  return (
    <div className="space-y-6" data-testid="line-connect">
      <section className="card p-5 md:p-6">
        <p className="text-sm text-muted">LINE: <b className="text-ink" data-testid="line-status">{label}</b></p>
        {status === "stopped" && lastError && <p className="mt-1 text-sm text-warning">{t.al_stopped_why}: {lastError}</p>}
        {!available ? <p className="mt-3 text-sm text-muted" data-testid="line-unavailable">{t.al_unavailable}</p> : status === "active" ? (
          <button type="button" className="btn btn-outline mt-4 min-h-11" disabled={pending} onClick={unlink} data-testid="line-disconnect">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.al_disconnect}</button>
        ) : (
          <div className="mt-4">
            <button type="button" className="btn btn-primary min-h-11" disabled={pending} onClick={begin} data-testid="line-start">{pending && <span className="ns-spinner size-4" aria-hidden />}{status === "pending" ? t.al_new_code : t.al_start}</button>
            {code && (
              <ol className="mt-5 space-y-3 text-sm" data-testid="line-steps">
                <li>{t.al_step1}{link && <> — <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">{t.al_open_oa}</a></>}</li>
                <li>{t.al_step2}<p className="mt-2 rounded-2xl bg-navy px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.3em] text-gold-light" data-testid="line-code">{code.code}</p><p className="mt-1 text-xs text-muted">{t.al_code_once}</p></li>
                <li>{t.al_step3}</li>
              </ol>
            )}
          </div>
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
