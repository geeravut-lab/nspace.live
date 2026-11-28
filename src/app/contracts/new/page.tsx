import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/engage/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { NewContractForm } from "./NewContractForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.ct_new, robots: { index: false } };
}

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ listing?: string }> }) {
  const [{ t, lang }, user, sp] = await Promise.all([getT(), getUser(), searchParams]);
  if (!user) redirect("/login?next=/contracts/new");
  if (!isUuid(sp.listing)) notFound();
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("id, owner_id, title_th, title_en").eq("id", sp.listing).maybeSingle();
  if (!l || l.owner_id !== user.id) notFound();
  const [{ data: convs }, { data: leads }] = await Promise.all([
    admin.from("conversations").select("buyer_id").eq("listing_id", l.id),
    admin.from("leads").select("buyer_id").eq("listing_id", l.id),
  ]);
  const ids = [...new Set([...(convs ?? []), ...(leads ?? [])].map((r) => r.buyer_id as string))];
  const { data: profs } = ids.length ? await admin.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const tenants = (profs ?? []).map((p) => ({ id: p.id as string, name: (p.display_name as string | null) ?? (p.id as string).slice(0, 8) }));
  return (
    <>
      <BackLink pathname="/contracts/new" t={t} />
      <PageHeader title={t.ct_new} desc={`${lang === "th" ? l.title_th : l.title_en ?? l.title_th ?? ""}`} />
      <NewContractForm t={t} listingId={l.id} tenants={tenants} />
    </>
  );
}
