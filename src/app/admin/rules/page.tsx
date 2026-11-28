import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { describeTick, RULE_ORDER } from "@/lib/automation/rules";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { RulesForm, type RuleItem } from "./RulesForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_rules_title };
}

export default async function RulesPage() {
  const { t, lang } = await getT();
  const admin = supabaseAdmin();
  const [{ data: rules }, { data: ticks }] = await Promise.all([
    admin.from("automation_rules").select("key, enabled, params, last_run_at, last_count"),
    admin.from("cron_ticks").select("started_at, summary").order("started_at", { ascending: false }).limit(5),
  ]);
  const byKey = new Map((rules ?? []).map((r) => [r.key as string, r]));
  const items: RuleItem[] = RULE_ORDER.filter((k) => byKey.has(k)).map((k) => {
    const r = byKey.get(k)!;
    return { key: k, enabled: r.enabled, params: r.params as Record<string, number>, lastRun: r.last_run_at, lastCount: r.last_count };
  });
  const titles = Object.fromEntries(RULE_ORDER.map((k) => [k, (t as Record<string, string>)[`rule_${k}`] ?? k]));
  const recent = (ticks ?? []).map((tk) => ({ at: new Date(tk.started_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB"), lines: describeTick(tk.summary, titles, t.adm_rules_off, t.adm_rules_stopped) }));
  return (
    <>
      <BackLink pathname="/admin/rules" t={t} />
      <PageHeader title={t.adm_rules_title} desc={t.adm_rules_desc} />
      <RulesForm t={t} lang={lang} items={items} recent={recent} />
    </>
  );
}
