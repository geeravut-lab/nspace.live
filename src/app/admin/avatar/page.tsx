import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadTakra } from "@/lib/takra/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { TakraForm } from "./TakraForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_av_title };
}
export default async function AvatarAdminPage() {
  const { t } = await getT();
  const cfg = await loadTakra();
  const admin = supabaseAdmin();
  const [q, f] = await Promise.all([admin.from("takra_sync").select("listing_id", { count: "exact", head: true }).eq("status", "queued"), admin.from("takra_sync").select("listing_id", { count: "exact", head: true }).eq("status", "failed")]);
  return (
    <>
      <BackLink pathname="/admin/avatar" t={t} />
      <PageHeader title={t.adm_av_title} desc={t.adm_av_desc} />
      {!piiConfigured() && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning">{t.adm_fs_pii_off}</p>}
      <TakraForm t={t} cfg={cfg} queued={q.count ?? 0} failed={f.count ?? 0} />
    </>
  );
}
