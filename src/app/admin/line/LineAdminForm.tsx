"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { saveLineLimitsAction, saveLineSettingsAction, testLinePushAction } from "@/app/actions/admin-line";

type Props = { t: Dict; webhookUrl: string; enabled: boolean; basicId: string; hasSecret: boolean; hasToken: boolean; cap: number; reserve: number; used: number; queued: number; failed: number; halted: { until: string; reason: string } | null };

export function LineAdminForm(p: Props) {
  const { t } = p;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [enabled, setEnabled] = useState(p.enabled);
  const [basic, setBasic] = useState(p.basicId);
  const [secret, setSecret] = useState("");
  const [token, setToken] = useState("");
  const [cap, setCap] = useState(String(p.cap));
  const [reserve, setReserve] = useState(String(p.reserve));
  const [resume, setResume] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>, after?: () => void) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
    after?.();
    setMsg({ kind: "ok", text: t.match_saved });
    router.refresh();
  });
  return (
    <div className="space-y-6" data-testid="line-admin">
      {p.halted && (
        <p role="alert" className="rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning" data-testid="line-halted">{t.adm_line_halted} {p.halted.until} ({p.halted.reason})</p>
      )}
      <form onSubmit={(e) => { e.preventDefault(); run(() => saveLineSettingsAction({ enabled, basicId: basic, secret, token }), () => { setSecret(""); setToken(""); }); }} className="card space-y-4 p-5 md:p-6">
        <div><p className="text-sm font-medium">{t.adm_line_webhook}</p><code className="mt-1 block break-all rounded-xl bg-surface-2 px-3 py-2 text-xs" data-testid="line-webhook-url">{p.webhookUrl}</code></div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-5 accent-[var(--color-primary)]" data-testid="line-enabled" />{t.adm_line_enabled}</label>
        <label className="block text-sm font-medium">{t.adm_line_basic}<input value={basic} onChange={(e) => setBasic(e.target.value)} className="field mt-1" maxLength={40} data-testid="line-basic" /></label>
        <label className="block text-sm font-medium">{t.adm_line_secret}: <span className="font-normal text-muted" data-testid="line-secret-state">{p.hasSecret ? t.adm_fs_key_set : t.adm_fs_key_none}</span>
          <input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={t.adm_fs_key_new} className="field mt-1" maxLength={200} data-testid="line-secret" /></label>
        <label className="block text-sm font-medium">{t.adm_line_token}: <span className="font-normal text-muted" data-testid="line-token-state">{p.hasToken ? t.adm_fs_key_set : t.adm_fs_key_none}</span>
          <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={t.adm_fs_key_new} className="field mt-1" maxLength={400} data-testid="line-token" /></label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="line-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
          <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="line-test" onClick={() => run(testLinePushAction)}>{t.adm_line_test}</button>
        </div>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); run(() => saveLineLimitsAction({ cap: Number(cap), reserve: Number(reserve), resume }), () => setResume(false)); }} className="card space-y-4 p-5 md:p-6">
        <p className="text-sm text-muted">{t.adm_line_used}: <b className="text-ink" data-testid="line-used">{p.used}</b> / {p.cap} · {t.adm_line_queue}: <b data-testid="line-queued">{p.queued}</b> {t.adm_line_queued} · <b>{p.failed}</b> {t.adm_line_failed}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t.adm_line_cap}<input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} className="field mt-1" data-testid="line-cap" /></label>
          <label className="block text-sm font-medium">{t.adm_line_reserve}<input inputMode="numeric" value={reserve} onChange={(e) => setReserve(e.target.value)} className="field mt-1" data-testid="line-reserve" /></label>
        </div>
        {p.halted && <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={resume} onChange={(e) => setResume(e.target.checked)} className="size-5 accent-[var(--color-primary)]" data-testid="line-resume" />{t.adm_line_resume}</label>}
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="line-limits-save">{t.adm_fs_save}</button>
      </form>
      {msg && <p role="note" data-testid={msg.kind === "ok" ? "line-ok" : "line-err"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
    </div>
  );
}
