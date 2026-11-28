import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/PageHeader";
import { CompareTable } from "./CompareTable";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.cmp_title };
}

export default async function ComparePage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.cmp_title} desc={t.cmp_desc} />
      <CompareTable t={t} />
    </div>
  );
}
