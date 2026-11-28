import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { TrustQueue, type QVerif, type QReport } from "./TrustQueue";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_trust_title };
}

export default async function TrustPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const active = tab === "reports" ? "reports" : "verif";
  const { t, lang } = await getT();
  const admin = supabaseAdmin();
  const [{ data: vs }, { data: rs }] = await Promise.all([
    admin.from("verifications").select("id, user_id, subject, listing_id, reference_no, doc_paths, submitted_at").eq("status", "pending").order("submitted_at", { ascending: true }).limit(100),
    admin.from("listing_reports").select("id, listing_id, reporter_id, reason, detail, created_at").eq("status", "open").order("created_at", { ascending: true }).limit(100),
  ]);
  const verifs = vs ?? [];
  const reports = rs ?? [];
  const [names, titles] = await Promise.all([
    displayNames([...verifs.map((v) => v.user_id), ...reports.map((r) => r.reporter_id)]),
    listingTitles([...verifs.map((v) => v.listing_id).filter(Boolean) as string[], ...reports.map((r) => r.listing_id)], lang),
  ]);
  const qv: QVerif[] = verifs.map((v) => ({ id: v.id, subject: v.subject, who: names.get(v.user_id) || v.user_id.slice(0, 8), listing: v.listing_id ? titles.get(v.listing_id)?.title ?? "" : "", reference: v.reference_no ?? "", docs: v.doc_paths as string[], at: v.submitted_at }));
  const qr: QReport[] = reports.map((r) => ({ id: r.id, reason: r.reason, detail: r.detail ?? "", listing: titles.get(r.listing_id)?.title ?? "", slug: titles.get(r.listing_id)?.slug ?? "", who: names.get(r.reporter_id) || r.reporter_id.slice(0, 8), at: r.created_at }));
  const tabCls = (on: boolean) => `inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium ${on ? "bg-primary text-on-primary" : ""}`;
  return (
    <>
      <BackLink pathname="/admin/trust" t={t} />
      <PageHeader title={t.adm_trust_title} desc={t.adm_trust_desc} />
      <div className="mb-5 flex gap-1 rounded-full bg-surface-2 p-1" role="group">
        <Link href="/admin/trust" className={tabCls(active === "verif")} aria-current={active === "verif"} data-testid="tab-verif">{t.adm_tab_verif} ({qv.length})</Link>
        <Link href="/admin/trust?tab=reports" className={tabCls(active === "reports")} aria-current={active === "reports"} data-testid="tab-reports">{t.adm_tab_reports} ({qr.length})</Link>
      </div>
      <TrustQueue t={t} lang={lang} tab={active} verifs={qv} reports={qr} />
    </>
  );
}
