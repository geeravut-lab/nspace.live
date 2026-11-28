import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { loadLineConfig } from "@/lib/line/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LineAdminForm } from "./LineAdminForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_line_title };
}

const nowMs = () => Date.now();

export default async function AdminLinePage() {
  const { t, lang } = await getT();
  const admin = supabaseAdmin();
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  const [cfg, { data: s }, used, queued, failed] = await Promise.all([
    loadLineConfig(),
    admin.from("notification_settings").select("line_monthly_cap, line_reserve, halted_until, halted_reason").eq("id", 1).maybeSingle(),
    admin.from("notification_queue").select("id", { count: "exact", head: true }).eq("status", "sent").gte("sent_at", monthStart),
    admin.from("notification_queue").select("id", { count: "exact", head: true }).eq("status", "queued"),
    admin.from("notification_queue").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  const halted = s?.halted_until && new Date(s.halted_until).getTime() > nowMs() ? { until: new Date(s.halted_until).toLocaleString(lang === "th" ? "th-TH" : "en-GB"), reason: s.halted_reason ?? "" } : null;
  return (
    <>
      <BackLink pathname="/admin/line" t={t} />
      <PageHeader title={t.adm_line_title} desc={t.adm_line_desc} />
      {!piiConfigured() && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning">{t.adm_fs_pii_off}</p>}
      <LineAdminForm t={t} webhookUrl={`${process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live"}/api/line/webhook`}
        enabled={cfg.enabled} basicId={cfg.basicId ?? ""} hasSecret={Boolean(cfg.secret)} hasToken={Boolean(cfg.token)}
        cap={s?.line_monthly_cap ?? 200} reserve={s?.line_reserve ?? 20} used={used.count ?? 0} queued={queued.count ?? 0} failed={failed.count ?? 0} halted={halted} />
    </>
  );
}
