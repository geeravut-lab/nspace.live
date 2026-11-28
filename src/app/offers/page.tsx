import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { listingTitles } from "@/lib/engage/read";
import { PageHeader } from "@/components/PageHeader";
import { OfferList, type OfferItem } from "./OfferList";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.of_title };
}

export default async function OffersPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/offers");
  const { t, lang } = await getT();
  const { data } = await (await supabaseServer()).from("price_offers").select("id, listing_id, offer_type, amount_thb, status, counter_thb, message, created_at").eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(100);
  const rows = data ?? [];
  const titles = await listingTitles(rows.map((r) => r.listing_id), lang);
  const items: OfferItem[] = rows.map((r) => ({ id: r.id, type: r.offer_type, amount: Number(r.amount_thb), counter: r.counter_thb == null ? null : Number(r.counter_thb), status: r.status, title: titles.get(r.listing_id)?.title ?? "", slug: titles.get(r.listing_id)?.slug ?? "", message: r.message }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.of_title} />
      <OfferList t={t} lang={lang} items={items} />
    </div>
  );
}
