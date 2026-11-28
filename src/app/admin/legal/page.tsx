import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadLegal } from "@/lib/listings/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LegalForm } from "./LegalForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_legal_title };
}

export default async function LegalPage() {
  const [{ t }, legal] = await Promise.all([getT(), loadLegal(true)]);
  return (
    <>
      <BackLink pathname="/admin/legal" t={t} />
      <PageHeader title={t.adm_legal_title} desc={t.adm_legal_desc} />
      <LegalForm t={t} legal={legal} />
    </>
  );
}
