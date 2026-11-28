import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadRates } from "@/lib/calc/server";
import { PageHeader } from "@/components/PageHeader";
import { Calculators } from "./Calculators";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.calc_title };
}

export default async function CalculatorsPage({ searchParams }: { searchParams: Promise<{ price?: string }> }) {
  const [{ t, lang }, rates, sp] = await Promise.all([getT(), loadRates(true), searchParams]);
  const price = Number(sp.price);
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.calc_title} desc={t.calc_desc} />
      <Calculators t={t} lang={lang} rates={rates} initialPrice={Number.isFinite(price) && price > 0 && price < 1e11 ? price : 3_000_000} />
    </div>
  );
}
