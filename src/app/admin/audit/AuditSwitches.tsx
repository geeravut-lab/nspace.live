"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { saveAuditSwitchesAction, purgeAuditAction } from "@/app/actions/admin-audit";

export function AuditSwitches({ t, enabled, kinds, off }: { t: Dict; enabled: boolean; kinds: string[]; off: string[] }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [keep, setKeep] = useState<string[]>(kinds.filter((k) => !off.includes(k)));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const toggle = (k: string) => setKeep((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  return (
    <form className="card p-5" data-testid="audit-switches" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await saveAuditSwitchesAction(on, keep, kinds); setMsg(r.ok ? { ok: true, text: t.saved } : { ok: false, text: errorText(r.code, t) }); if (r.ok) router.refresh(); }); }}>
      <label className="flex items-center justify-between gap-4">
        <span><span className="font-semibold">{t.aud_master}</span><span className="block text-sm text-muted">{t.aud_master_desc}</span></span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-6 accent-[var(--c-primary)]" data-testid="audit-enabled" aria-label={t.aud_master} />
      </label>
      <fieldset className={`mt-4 ${on ? "" : "opacity-50"}`} disabled={!on || pending}>
        <legend className="text-sm font-medium">{t.aud_groups}</legend>
        <p className="mt-1 text-xs text-muted">{t.aud_groups_desc}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {kinds.map((k) => (
            <li key={k}>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                <input type="checkbox" checked={k === "audit" ? true : keep.includes(k)} disabled={k === "audit"} onChange={() => toggle(k)} className="size-5 accent-[var(--c-primary)]" data-testid={`audit-kind-${k}`} />
                <span className="font-mono text-xs">{k}</span>
                {k === "audit" && <span className="ml-auto text-[11px] text-muted">{t.aud_always}</span>}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="audit-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
        {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "audit-ok" : "audit-err"}>{msg.text}</p>}
      </div>
    </form>
  );
}

export function PurgeBox({ t }: { t: Dict }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form className="card p-5" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await purgeAuditAction(text); setMsg(r.ok ? `${t.aud_purged}: ${r.rows}` : errorText(r.code, t)); setText(""); router.refresh(); }); }}>
      <h2 className="font-semibold">{t.aud_purge_title}</h2>
      <p className="mt-1 text-sm text-muted">{t.aud_purge_desc}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium">{t.aud_purge_type}<input value={text} onChange={(e) => setText(e.target.value)} className="field mt-1 w-40" data-testid="audit-purge-text" autoComplete="off" /></label>
        <button type="submit" className="btn btn-outline min-h-11" disabled={pending || text !== "PURGE"} data-testid="audit-purge">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.aud_purge_btn}</button>
      </div>
      {msg && <p role="note" className="mt-2 text-sm" data-testid="audit-purge-msg">{msg}</p>}
    </form>
  );
}
