import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadPlacesConfig } from "@/lib/living/server";
import { piiConfigured } from "@/lib/crypto/pii";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PlacesForm } from "./PlacesForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_pl_title };
}
export default async function PlacesPage() {
  const [{ t }, cfg] = await Promise.all([getT(), loadPlacesConfig()]);
  return (
    <>
      <BackLink pathname="/admin/places" t={t} />
      <PageHeader title={t.adm_pl_title} desc={t.adm_pl_desc} />
      {!piiConfigured() && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning">{t.adm_fs_pii_off}</p>}
      <PlacesForm t={t} cfg={cfg} />
    </>
  );
}
