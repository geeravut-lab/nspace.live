import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { PageHeader } from "@/components/PageHeader";
import { LeadBoard, type LeadItem } from "./LeadBoard";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.ld_title };
}

export default async function LeadsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/leads");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const [{ data: leads }, { data: offers }, { data: convs }] = await Promise.all([
    sb.from("leads").select("id, listing_id, buyer_id, stage, note, source, updated_at").eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(200),
    sb.from("price_offers").select("id, listing_id, buyer_id, offer_type, amount_thb, status, message").eq("owner_id", user.id).in("status", ["submitted", "countered"]).limit(200),
    sb.from("conversations").select("id, listing_id, buyer_id").eq("owner_id", user.id).limit(200),
  ]);
  const rows = leads ?? [];
  const [names, titles] = await Promise.all([displayNames(rows.map((r) => r.buyer_id)), listingTitles(rows.map((r) => r.listing_id), lang)]);
  const items: LeadItem[] = rows.map((r) => ({
    id: r.id, stage: r.stage, note: r.note ?? "", buyer: names.get(r.buyer_id) || t.ld_buyer, title: titles.get(r.listing_id)?.title ?? "", slug: titles.get(r.listing_id)?.slug ?? "",
    chatId: (convs ?? []).find((c) => c.listing_id === r.listing_id && c.buyer_id === r.buyer_id)?.id ?? null,
    offer: (offers ?? []).filter((o) => o.listing_id === r.listing_id && o.buyer_id === r.buyer_id).map((o) => ({ id: o.id, type: o.offer_type, amount: Number(o.amount_thb), status: o.status, message: o.message }))[0] ?? null,
  }));
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.ld_title} desc={t.ld_desc} />
      <LeadBoard t={t} lang={lang} items={items} />
    </div>
  );
}
