import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getCardsByIds } from "@/lib/listings/server";
import { attachMatch } from "@/lib/fengshui/match";
import { PageHeader } from "@/components/PageHeader";
import { ListingCard } from "@/components/listings/ListingCard";
import { RecentList } from "./RecentList";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.fav_title };
}

export default async function SavedPage() {
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  let cards: Awaited<ReturnType<typeof getCardsByIds>> = [];
  if (user) {
    const { data } = await (await supabaseServer()).from("favorites").select("listing_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
    cards = await attachMatch(await getCardsByIds((data ?? []).map((f) => f.listing_id), ui), user.id);
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.fav_title} desc={t.fav_desc} />
      {!user ? (
        <div className="card mb-10 p-6" data-testid="fav-login"><p className="text-muted">{t.fav_login}</p><Link href="/login?next=/saved" className="btn btn-primary mt-4">{t.navLogin}</Link></div>
      ) : cards.length === 0 ? (
        <p className="card mb-10 p-8 text-center text-muted" data-testid="fav-empty">{t.fav_empty}</p>
      ) : (
        <div className="mb-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="fav-list">
          {cards.map((c) => <ListingCard key={c.id} c={c} t={t} lang={lang} signedIn favorite returnTo="/saved" />)}
        </div>
      )}
      <h2 className="gold-rule font-display text-2xl font-semibold">{t.recent_title}</h2>
      <RecentList t={t} signedIn={Boolean(user)} />
    </div>
  );
}
