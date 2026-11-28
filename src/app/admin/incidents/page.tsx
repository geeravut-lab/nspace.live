import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hoursLeft, incidentUrgency } from "@/lib/ops/health";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { IncidentsPanel, type IncidentView } from "./IncidentsPanel";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminIncidents };
}
const nowMs = () => Date.now();

export default async function IncidentsPage() {
  await requireAdminPage();
  const { t } = await getT();
  const { data } = await supabaseAdmin().from("security_incidents").select("*").order("detected_at", { ascending: false }).limit(100);
  const now = nowMs();
  const items: IncidentView[] = (data ?? []).map((i) => ({ id: i.id, title: i.title, severity: i.severity, summary: i.summary ?? "", affected: i.affected_estimate, status: i.status, detectedAt: i.detected_at, pdpc: i.pdpc_notified_at, subjects: i.subjects_notified_at, hours: hoursLeft(i.detected_at, now), urgency: incidentUrgency(i, now) }));
  return (
    <>
      <BackLink pathname="/admin/incidents" t={t} />
      <PageHeader title={t.navAdminIncidents} desc={t.inc9_desc} />
      <IncidentsPanel t={t} items={items} />
    </>
  );
}
