"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { ProviderConfig } from "@/lib/fengshui/provider";
import { saveFengShuiProviderAction, testFengShuiProviderAction } from "@/app/actions/admin-fengshui";

export function ProviderForm({ t, cfg }: { t: Dict; cfg: ProviderConfig }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [provider, setProvider] = useState(cfg.provider);
  const [mode, setMode] = useState(cfg.mode);
  const [endpoint, setEndpoint] = useState(cfg.endpoint ?? "");
  const [quota, setQuota] = useState(String(cfg.dailyQuota));
  const [hours, setHours] = useState(String(cfg.cacheHours));
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const r = await saveFengShuiProviderAction({ provider, mode, endpoint, dailyQuota: Number(quota), cacheHours: Number(hours), apiKey, clearKey });
      if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
      setApiKey(""); setClearKey(false);
      setMsg({ kind: "ok", text: t.match_saved });
      router.refresh();
    });
  }
  function test() {
    setMsg(null);
    start(async () => {
      const r = await testFengShuiProviderAction();
      setMsg(r.ok ? { kind: "ok", text: `${t.adm_fs_test_ok} ${r.score}` } : { kind: "err", text: errorText(r.code, t) });
    });
  }

  return (
    <form onSubmit={save} className="card space-y-5 p-5 md:p-6" data-testid="fs-provider-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">{t.adm_fs_provider}
          <select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className="field mt-1" data-testid="fsp-provider">
            <option value="builtin">{t.adm_fs_p_builtin}</option><option value="roxyapi">{t.adm_fs_p_roxyapi}</option><option value="generic">{t.adm_fs_p_generic}</option>
          </select>
        </label>
        <label className="block text-sm font-medium">{t.adm_fs_mode}
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="field mt-1" data-testid="fsp-mode">
            <option value="off">{t.adm_fs_m_off}</option><option value="primary">{t.adm_fs_m_primary}</option><option value="compare">{t.adm_fs_m_compare}</option>
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">{t.adm_fs_endpoint}
        <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://api.example.com/feng-shui" className="field mt-1" inputMode="url" maxLength={300} data-testid="fsp-endpoint" />
      </label>
      <div>
        <p className="text-sm font-medium">{t.adm_fs_key}: <span className="font-normal text-muted" data-testid="fsp-key-state">{cfg.hasKey ? t.adm_fs_key_set : t.adm_fs_key_none}</span></p>
        <input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={t.adm_fs_key_new} className="field mt-1" maxLength={500} data-testid="fsp-key" />
        {cfg.hasKey && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={clearKey} onChange={(e) => setClearKey(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />{t.adm_fs_key_clear}</label>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">{t.adm_fs_quota}<input inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} className="field mt-1" data-testid="fsp-quota" /></label>
        <label className="block text-sm font-medium">{t.adm_fs_cache}<input inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} className="field mt-1" data-testid="fsp-cache" /></label>
      </div>
      {msg && <p role="note" data-testid={msg.kind === "ok" ? "fsp-ok" : "fsp-error"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="fsp-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
        <button type="button" className="btn btn-outline min-h-11" disabled={pending || provider === "builtin"} onClick={test} data-testid="fsp-test">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_test}</button>
      </div>
    </form>
  );
}
