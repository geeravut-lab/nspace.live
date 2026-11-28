import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { PageHeader } from "@/components/PageHeader";
import { Assistant } from "./Assistant";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.as_title };
}

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  if (!(await featureEnabled("ai_chat"))) notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=/assistant");
  const { t, ui } = await getT();
  const q = (await searchParams).q;
  const initial = (Array.isArray(q) ? q[0] : q ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 600);
  return (
    <div className="mx-auto flex max-w-2xl flex-col px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.as_title} desc={t.as_desc} />
      <Assistant t={t} ui={ui} initial={initial} />
    </div>
  );
}
