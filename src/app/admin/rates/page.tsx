import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadRates } from "@/lib/calc/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { RatesForm } from "./RatesForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_rates_title };
}
export default async function RatesPage() {
  const [{ t }, rates] = await Promise.all([getT(), loadRates(true)]);
  return (
    <>
      <BackLink pathname="/admin/rates" t={t} />
      <PageHeader title={t.adm_rates_title} desc={t.adm_rates_desc} />
      <RatesForm t={t} rates={rates} />
    </>
  );
}
