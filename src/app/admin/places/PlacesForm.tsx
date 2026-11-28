"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { PlacesConfig } from "@/lib/living/server";
import { clearSurroundingsCacheAction, savePlacesProviderAction, testPlacesProviderAction } from "@/app/actions/admin-places";

export function PlacesForm({ t, cfg }: { t: Dict; cfg: PlacesConfig }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [provider, setProvider] = useState(cfg.provider);
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string } & Record<string, unknown>>, okText: (r: Record<string, unknown>) => string) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) === t.err_unknown && r.code === "err_provider_failed" ? t.adm_pl_test_none : errorText(r.code, t) });
    setMsg({ kind: "ok", text: okText(r) });
    router.refresh();
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => savePlacesProviderAction({ provider, apiKey, clearKey }), () => { setApiKey(""); setClearKey(false); return t.match_saved; }); }} className="card space-y-5 p-5 md:p-6" data-testid="places-form">
      <label className="block text-sm font-medium">{t.adm_pl_provider}
        <select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className="field mt-1" data-testid="pl-provider">
          <option value="geoapify">{t.adm_pl_geoapify}</option><option value="overpass">{t.adm_pl_overpass}</option>
        </select>
      </label>
      <div>
        <p className="text-sm font-medium">{t.adm_fs_key}: <span className="font-normal text-muted" data-testid="pl-key-state">{cfg.hasKey ? t.adm_fs_key_set : t.adm_fs_key_none}</span></p>
        <input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={t.adm_fs_key_new} className="field mt-1" maxLength={200} data-testid="pl-key" />
        {cfg.hasKey && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={clearKey} onChange={(e) => setClearKey(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />{t.adm_fs_key_clear}</label>}
      </div>
      {msg && <p role="note" data-testid={msg.kind === "ok" ? "pl-ok" : "pl-error"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="pl-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
        <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="pl-test" onClick={() => run(testPlacesProviderAction, (r) => `${t.adm_pl_test_ok} ${String(r.provider)} (${String(r.ms)} ms) · ${t.pls_transit}: ${r.transit == null ? t.pls_unknown : `${r.transit} m`} · ${t.pls_hospital}: ${r.hospital == null ? t.pls_unknown : `${r.hospital} m`}`)}>{t.adm_pl_test}</button>
        <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="pl-clear" onClick={() => run(clearSurroundingsCacheAction, () => t.adm_pl_cleared)}>{t.adm_pl_clear_cache}</button>
      </div>
    </form>
  );
}
