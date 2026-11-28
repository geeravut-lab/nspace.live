import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PrivacyPanel } from "./PrivacyPanel";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.accountPrivacy };
}

export type ConsentState = Record<string, { granted: boolean; version: string; at: string } | undefined>;

export default async function PrivacyPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account/privacy");
  const { t } = await getT();
  const { data } = await (await supabaseServer()).from("consents").select("purpose, version, granted, at").eq("user_id", user.id).order("at", { ascending: true });
  const state: ConsentState = {};
  for (const r of data ?? []) state[r.purpose] = { granted: r.granted, version: r.version, at: r.at };
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/account/privacy" t={t} />
      <PageHeader title={t.privacyTitle} desc={t.privacyDesc} />
      <PrivacyPanel t={t} state={state} />
    </div>
  );
}
