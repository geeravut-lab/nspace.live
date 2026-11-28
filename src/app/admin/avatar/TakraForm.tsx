"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { TakraConfig } from "@/lib/takra/server";
import { saveTakraAction } from "@/app/actions/takra";
import { DEFAULT_ALLOWED_HOSTS } from "@/lib/takra/embed";

export function TakraForm({ t, cfg, queued, failed }: { t: Dict; cfg: TakraConfig; queued: number; failed: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState(cfg.mode);
  const [embed, setEmbed] = useState(cfg.embedUrl ?? "");
  const [api, setApi] = useState(cfg.apiBase ?? "");
  const [key, setKey] = useState("");
  const [clear, setClear] = useState(false);
  const [fb, setFb] = useState(cfg.fallbackAssistant);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await saveTakraAction({ mode, embedUrl: embed, apiBase: api, apiKey: key, clearKey: clear, fallbackAssistant: fb }); if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) }); setKey(""); setClear(false); setMsg({ kind: "ok", text: t.match_saved }); router.refresh(); }); }} className="card space-y-4 p-5 md:p-6" data-testid="takra-form">
      <p className="rounded-xl bg-warning/15 px-3 py-2 text-xs text-warning" data-testid="takra-unverified">{t.adm_av_unverified}</p>
      <label className="block text-sm font-medium">{t.adm_fs_mode}
        <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="field mt-1" data-testid="takra-mode"><option value="off">{t.adm_fs_m_off}</option><option value="embed">{t.adm_av_embed}</option><option value="api">{t.adm_av_api}</option></select>
      </label>
      <label className="block text-sm font-medium">{t.adm_av_embed_url}<input value={embed} onChange={(e) => setEmbed(e.target.value)} placeholder="https://takra.ai/…" className="field mt-1" maxLength={400} data-testid="takra-embed" /></label>
      <p className="text-xs text-muted">{t.adm_av_hosts}: {DEFAULT_ALLOWED_HOSTS.join(", ")}</p>
      <label className="block text-sm font-medium">{t.adm_av_api_base}<input value={api} onChange={(e) => setApi(e.target.value)} placeholder="https://api.example.com/properties" className="field mt-1" maxLength={300} data-testid="takra-api" /></label>
      <div><p className="text-sm font-medium">{t.adm_fs_key}: <span className="font-normal text-muted" data-testid="takra-key-state">{cfg.hasKey ? t.adm_fs_key_set : t.adm_fs_key_none}</span></p>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={t.adm_fs_key_new} className="field mt-1" maxLength={300} data-testid="takra-key" />
        {cfg.hasKey && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />{t.adm_fs_key_clear}</label>}</div>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={fb} onChange={(e) => setFb(e.target.checked)} className="size-5 accent-[var(--color-primary)]" data-testid="takra-fallback" />{t.adm_av_fallback}</label>
      <p className="text-sm text-muted">{t.adm_line_queue}: <b>{queued}</b> {t.adm_line_queued} · <b>{failed}</b> {t.adm_line_failed}</p>
      {msg && <p role="note" data-testid={msg.kind === "ok" ? "takra-ok" : "takra-err"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
      <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="takra-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
    </form>
  );
}
