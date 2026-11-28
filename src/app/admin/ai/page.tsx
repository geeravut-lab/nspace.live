import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { aiKeyStatus, loadAiState } from "@/lib/ai/server";
import { PROVIDERS, TASK_ROUTES } from "@/lib/ai/registry";
import { PROVIDER_IDS, TASK_KINDS } from "@/lib/ai/types";
import { piiConfigured } from "@/lib/crypto/pii";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AiAdminForm } from "./AiAdminForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_ai_title };
}

export default async function AdminAiPage() {
  const { t, lang } = await getT();
  const [state, keys, { data: events }] = await Promise.all([loadAiState(true), aiKeyStatus(), supabaseAdmin().from("ai_events").select("provider, task, status, error_code, created_at").order("created_at", { ascending: false }).limit(30)]);
  const tasks = TASK_KINDS.map((k) => {
    const base = TASK_ROUTES[k];
    const o = state.settings.routes[k];
    return {
      key: k, label: base.label,
      primary: o?.primary ?? base.primary, fallback: (o?.fallback ?? base.fallback ?? "none") as string,
      models: Object.fromEntries(PROVIDER_IDS.map((p) => [p, state.settings.models[p]?.[k] ?? ""])) as Record<string, string>,
      defaults: Object.fromEntries(PROVIDER_IDS.map((p) => [p, PROVIDERS[p].models[k]])) as Record<string, string>,
    };
  });
  return (
    <>
      <BackLink pathname="/admin/ai" t={t} />
      <PageHeader title={t.adm_ai_title} desc={t.adm_ai_desc} />
      {!piiConfigured() && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning">{t.adm_fs_pii_off}</p>}
      <AiAdminForm t={t} lang={lang} keys={keys} tasks={tasks} dailyLimit={state.settings.dailyLimit}
        events={(events ?? []).map((e) => ({ provider: e.provider, task: e.task, status: e.status, code: e.error_code ?? "", at: new Date(e.created_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB") }))} />
    </>
  );
}
