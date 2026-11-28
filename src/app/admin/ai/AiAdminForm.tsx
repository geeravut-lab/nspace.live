"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { PROVIDER_IDS, type ProviderId } from "@/lib/ai/types";
import { listAiModelsAction, saveAiSettingsAction, testAiModelAction } from "@/app/actions/admin-ai";

type Task = { key: string; label: string; primary: string; fallback: string; models: Record<string, string>; defaults: Record<string, string> };
type Props = { t: Dict; lang: "th" | "en"; keys: Record<ProviderId, "db" | "env" | "missing">; tasks: Task[]; dailyLimit: number; events: { provider: string; task: string; status: string; code: string; at: string }[] };

export function AiAdminForm({ t, keys, tasks, dailyLimit, events }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [routes, setRoutes] = useState<Record<string, { primary: string; fallback: string }>>(Object.fromEntries(tasks.map((x) => [x.key, { primary: x.primary, fallback: x.fallback }])));
  const [models, setModels] = useState<Record<string, Record<string, string>>>(Object.fromEntries(PROVIDER_IDS.map((p) => [p, Object.fromEntries(tasks.map((x) => [x.key, x.models[p] ?? ""]))])));
  const [newKeys, setNewKeys] = useState<Record<string, string>>({});
  const [clear, setClear] = useState<string[]>([]);
  const [limit, setLimit] = useState(String(dailyLimit));
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [list, setList] = useState<{ p: string; models: string[] } | null>(null);
  const label = (s: "db" | "env" | "missing") => (s === "missing" ? t.adm_fs_key_none : s === "env" ? t.adm_ai_key_env : t.adm_fs_key_set);
  const err = (code?: string, reasons?: string[]) => `${errorText(code, t)}${reasons?.length ? ` (${reasons.join(", ")})` : ""}`;
  return (
    <div className="space-y-6" data-testid="ai-admin">
      <form onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await saveAiSettingsAction({ routes, models, dailyLimit: Number(limit), keys: newKeys, clearKeys: clear }); if (!r.ok) return setMsg({ kind: "err", text: err(r.code) }); setNewKeys({}); setClear([]); setMsg({ kind: "ok", text: t.match_saved }); router.refresh(); }); }} className="space-y-5">
        <section className="card p-5 md:p-6"><h2 className="font-semibold">{t.adm_ai_providers}</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {PROVIDER_IDS.map((p) => (
              <div key={p} className="rounded-2xl border border-line p-3" data-testid={`prov-${p}`}>
                <p className="font-medium">{p === "anthropic" ? "Anthropic Claude" : "Google Gemini"} — <span className="font-normal text-muted" data-testid={`prov-state-${p}`}>{label(keys[p])}</span></p>
                <input type="password" autoComplete="off" value={newKeys[p] ?? ""} onChange={(e) => setNewKeys({ ...newKeys, [p]: e.target.value })} placeholder={t.adm_fs_key_new} className="field mt-2" maxLength={300} data-testid={`prov-key-${p}`} />
                {keys[p] === "db" && <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={clear.includes(p)} onChange={(e) => setClear(e.target.checked ? [...clear, p] : clear.filter((x) => x !== p))} className="size-4 accent-[var(--color-primary)]" />{t.adm_fs_key_clear}</label>}
                <button type="button" className="btn btn-outline mt-2 min-h-9 px-3 text-xs" disabled={pending || keys[p] === "missing"} data-testid={`prov-models-${p}`} onClick={() => start(async () => { const r = await listAiModelsAction(p); if (!r.ok) return setMsg({ kind: "err", text: err(r.code) }); setList({ p, models: r.models ?? [] }); })}>{t.adm_ai_list_models}</button>
              </div>
            ))}
          </div>
          {list && <p className="mt-3 break-words text-xs text-muted" data-testid="model-list"><b>{list.p}</b>: {list.models.join(", ") || "—"}</p>}
          <label className="mt-4 block max-w-xs text-sm font-medium">{t.adm_ai_limit}<input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} className="field mt-1" data-testid="ai-limit" /></label>
        </section>
        <section className="card p-5 md:p-6"><h2 className="font-semibold">{t.adm_ai_routes}</h2><p className="mt-1 text-xs text-muted">{t.adm_ai_effect}</p>
          <div className="mt-3 space-y-4">
            {tasks.map((x) => (
              <div key={x.key} className="rounded-2xl border border-line p-3" data-testid="ai-task" data-task={x.key}>
                <p className="font-medium">{x.label} <span className="text-xs text-muted">({x.key})</span></p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium">{t.adm_ai_primary}
                    <select value={routes[x.key].primary} onChange={(e) => setRoutes({ ...routes, [x.key]: { ...routes[x.key], primary: e.target.value } })} className="field mt-1" data-testid={`route-primary-${x.key}`}>{PROVIDER_IDS.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
                  <label className="block text-xs font-medium">{t.adm_ai_fallback}
                    <select value={routes[x.key].fallback} onChange={(e) => setRoutes({ ...routes, [x.key]: { ...routes[x.key], fallback: e.target.value } })} className="field mt-1" data-testid={`route-fallback-${x.key}`}><option value="none">{t.adm_ai_none}</option>{PROVIDER_IDS.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
                  {PROVIDER_IDS.map((p) => (
                    <div key={p} className="flex items-end gap-2">
                      <label className="block flex-1 text-xs font-medium">{t.adm_ai_model} · {p}<input value={models[p][x.key]} onChange={(e) => setModels({ ...models, [p]: { ...models[p], [x.key]: e.target.value } })} placeholder={x.defaults[p]} className="field mt-1" data-testid={`model-${p}-${x.key}`} /></label>
                      <button type="button" className="btn btn-outline min-h-10 px-3 text-xs" disabled={pending || keys[p] === "missing"} data-testid={`test-${p}-${x.key}`} onClick={() => start(async () => { const r = await testAiModelAction(p, models[p][x.key] || x.defaults[p]); setMsg(r.ok ? { kind: "ok", text: `${t.adm_ai_test_ok} (${r.ms} ms)` } : { kind: "err", text: err(r.code) }); })}>{t.adm_ai_test}</button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
        {msg && <p role="note" data-testid={msg.kind === "ok" ? "ai-ok" : "ai-err"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="ai-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
      </form>
      <section className="card p-5 md:p-6"><h2 className="font-semibold">{t.adm_ai_events}</h2>
        {events.length === 0 ? <p className="mt-2 text-sm text-muted">—</p> : <ul className="mt-2 space-y-1 text-xs" data-testid="ai-events">{events.map((e, i) => <li key={i}>{e.at} · {e.provider} · {e.task} · <b>{e.status}</b> {e.code}</li>)}</ul>}
      </section>
    </div>
  );
}
