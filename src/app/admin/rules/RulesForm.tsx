"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { runTickNowAction, saveRuleAction } from "@/app/actions/admin-rules";

export type RuleItem = { key: string; enabled: boolean; params: Record<string, number>; lastRun: string | null; lastCount: number | null };

function Rule({ t, lang, r }: { t: Dict; lang: "th" | "en"; r: RuleItem }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [enabled, setEnabled] = useState(r.enabled);
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(Object.entries(r.params).map(([k, v]) => [k, String(v)])));
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const tt = t as Record<string, string>;
  return (
    <li className="card p-4" data-testid="rule" data-key={r.key}>
      <form onSubmit={(e) => { e.preventDefault(); setMsg(null); start(async () => { const x = await saveRuleAction(r.key, enabled, Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Number(v)]))); if (!x.ok) return setMsg({ kind: "err", text: errorText(x.code, t) }); setMsg({ kind: "ok", text: t.match_saved }); router.refresh(); }); }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">{tt[`rule_${r.key}`] ?? r.key}</p>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-5 accent-[var(--color-primary)]" data-testid="rule-enabled" />{t.adm_rules_enabled}</label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.keys(r.params).map((k) => (
            <label key={k} className="block text-xs font-medium">{tt[`rp_${k}`] ?? k}<input inputMode="numeric" value={vals[k] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} className="field mt-1" data-testid={`rule-param-${k}`} /></label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t.adm_rules_last}: {r.lastRun ? `${new Date(r.lastRun).toLocaleString(lang === "th" ? "th-TH" : "en-GB")} · ${t.adm_rules_count} ${r.lastCount ?? 0}` : t.adm_rules_never}</p>
        <button type="submit" className="btn btn-outline mt-3 min-h-10 text-sm" disabled={pending} data-testid="rule-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
        {msg && <p role="note" className={`mt-2 text-xs ${msg.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={msg.kind === "ok" ? "rule-ok" : "rule-err"}>{msg.text}</p>}
      </form>
    </li>
  );
}

export function RulesForm({ t, lang, items, recent }: { t: Dict; lang: "th" | "en"; items: RuleItem[]; recent: { at: string; lines: string[] }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-6" data-testid="rules">
      <button type="button" className="btn btn-primary min-h-11" disabled={pending} data-testid="tick-now" onClick={() => start(async () => { await runTickNowAction(); router.refresh(); })}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_rules_run_now}</button>
      <ul className="space-y-3">{items.map((r) => <Rule key={r.key} t={t} lang={lang} r={r} />)}</ul>
      <section><h2 className="font-semibold">{t.adm_rules_recent}</h2>
        <ul className="mt-3 space-y-3 text-sm" data-testid="ticks">{recent.map((x, i) => <li key={i} className="card p-3"><p className="text-xs text-muted">{x.at}</p><ul className="mt-1 list-disc pl-5">{x.lines.map((l, k) => <li key={k}>{l}</li>)}</ul></li>)}</ul>
      </section>
    </div>
  );
}
