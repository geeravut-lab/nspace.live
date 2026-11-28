"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { savePromptAdditionAction } from "@/app/actions/admin-ai";

type Item = { key: string; label: string; editable: boolean; system: string; current: string; history: { body: string; at: string }[] };

function One({ t, it }: { t: Dict; it: Item }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(it.current);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  return (
    <li className="card p-4" data-testid="prompt-task" data-task={it.key}>
      <p className="font-medium">{it.label} <span className="text-xs text-muted">({it.key})</span> {!it.editable && <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted" data-testid="prompt-locked">{t.adm_prompts_locked}</span>}</p>
      <details className="mt-2"><summary className="cursor-pointer text-xs text-primary">{t.adm_prompts_system}</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-xs" tabIndex={0}>{it.system}</pre></details>
      {it.editable && (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await savePromptAdditionAction(it.key, text); if (!r.ok) return setMsg({ kind: "err", text: `${errorText(r.code, t)}${r.reasons?.length ? ` (${r.reasons.join(", ")})` : ""}` }); setMsg({ kind: "ok", text: t.match_saved }); router.refresh(); }); }}>
          <label className="block text-xs font-medium">{t.adm_prompts_extra}<textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1500} className="field mt-1" data-testid="prompt-extra" /></label>
          <button type="submit" className="btn btn-outline mt-2 min-h-10 text-sm" disabled={pending} data-testid="prompt-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
          {msg && <p role="note" className={`mt-2 text-xs ${msg.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={msg.kind === "ok" ? "prompt-ok" : "prompt-err"}>{msg.text}</p>}
        </form>
      )}
      {it.history.length > 0 && <p className="mt-2 text-xs text-muted">{t.adm_prompts_history}: {it.history.map((h) => h.at).join(" · ")}</p>}
    </li>
  );
}
export function PromptsForm({ t, items }: { t: Dict; items: Item[] }) {
  return <ul className="space-y-3" data-testid="prompts">{items.map((it) => <One key={it.key} t={t} it={it} />)}</ul>;
}
