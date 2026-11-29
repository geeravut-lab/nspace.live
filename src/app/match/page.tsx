import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Compass } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { piiConfigured } from "@/lib/crypto/pii";
import { loadBuyerProfile } from "@/lib/fengshui/profile";
import { computeKua } from "@/lib/fengshui/core";
import { mansionTable, SECTORS, type MansionStar } from "@/lib/fengshui/data";
import { parseSearchParams, searchListings, searchHref } from "@/lib/listings/search";
import { ListingCard } from "@/components/listings/ListingCard";
import { PageHeader } from "@/components/PageHeader";
import { CompassTool } from "@/components/compass/CompassTool";
import { ProfileForm } from "./ProfileForm";
import { WishForm, type Wish } from "./WishForm";
import { supabaseServer } from "@/lib/supabase/server";
import { listingTitles } from "@/lib/engage/read";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.match_title };
}

export default async function MatchPage() {
  if (!(await featureEnabled("feng_shui"))) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  const profile = user ? await loadBuyerProfile(user.id) : null;
  const kua = profile ? computeKua(profile.birth_date, profile.gender) : null;
  const table = kua ? mansionTable(kua.kua) : null;
  const good = table ? SECTORS.filter((s) => ["sheng_qi", "tian_yi", "yan_nian", "fu_wei"].includes(table[s])) : [];
  const bad = table ? SECTORS.filter((s) => !["sheng_qi", "tian_yi", "yan_nian", "fu_wei"].includes(table[s])) : [];
  const top = profile ? (await searchListings({ ...parseSearchParams({ sort: "match" }), page: 1 }, ui, user!.id)).items.filter((c) => c.match).slice(0, 6) : [];
  const sb = user ? await supabaseServer() : null;
  const [{ data: wishRow }, { data: ro }] = sb && user
    ? await Promise.all([sb.from("buyer_wishes").select("*").maybeSingle(), sb.from("reverse_offers").select("id, listing_id").eq("status", "sent").order("created_at", { ascending: false }).limit(30)])
    : [{ data: null }, { data: [] as { id: string; listing_id: string }[] }];
  const titles = await listingTitles((ro ?? []).map((r) => r.listing_id), lang);
  const inbox = (ro ?? []).filter((r) => titles.has(r.listing_id)).map((r) => ({ id: r.id, slug: titles.get(r.listing_id)!.slug, title: titles.get(r.listing_id)!.title }));
  const wish: Wish = { enabled: Boolean(wishRow?.enabled), mode: (wishRow?.mode as "buy" | "rent") ?? "buy", provinces: wishRow?.provinces ?? [], propertyTypes: wishRow?.property_types ?? [], maxPrice: wishRow?.max_price_thb ? String(Number(wishRow.max_price_thb)) : "", minBedrooms: wishRow?.min_bedrooms != null ? String(wishRow.min_bedrooms) : "", minMatch: wishRow?.min_match != null ? String(wishRow.min_match) : "" };
  const dirName = (s: (typeof SECTORS)[number]) => t[`dir_${s}` as const];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.match_title} desc={t.match_intro} />
      <p className="mb-6 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary" data-testid="match-privacy">{t.match_privacy_note}</p>
      <CompassTool t={t} />

      {!user ? (
        <div className="card p-6" data-testid="match-login">
          <p className="text-muted">{t.match_signin}</p>
          <Link href="/login?next=/match" className="btn btn-primary mt-4">{t.navLogin}</Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <ProfileForm t={t} initial={profile} piiReady={piiConfigured()} />
          <div className="space-y-5">
            {kua && table && (
              <section className="card p-5" data-testid="match-kua">
                <p className="flex items-center gap-2 text-sm font-semibold"><Compass aria-hidden className="size-4 text-gold-ink" />{t.match_kua}</p>
                <p className="mt-1 font-display text-5xl font-bold" data-testid="kua-number">{kua.kua}</p>
                <p className="text-sm text-muted">{kua.group === "east" ? t.match_group_east : t.match_group_west} · {t[`el_${kua.element}` as const]}</p>
                {kua.lichunBoundary && <p className="mt-2 text-xs text-warning">{t.match_lichun}</p>}
                <p className="mt-4 text-xs font-semibold text-primary">{t.match_dirs_good}</p>
                <ul className="mt-1 space-y-0.5 text-sm">{good.map((s) => <li key={s}>{dirName(s)} <span className="text-muted">· {t[`mansion_${table[s] as MansionStar}` as const]}</span></li>)}</ul>
                <p className="mt-4 text-xs font-semibold text-warning">{t.match_dirs_bad}</p>
                <ul className="mt-1 space-y-0.5 text-sm">{bad.map((s) => <li key={s}>{dirName(s)} <span className="text-muted">· {t[`mansion_${table[s] as MansionStar}` as const]}</span></li>)}</ul>
              </section>
            )}
          </div>
        </div>
      )}

      {user && <WishForm t={t} lang={lang} initial={wish} hasWish={Boolean(wishRow)} inbox={inbox} />}

      {user && profile && (
        <section className="mt-10" data-testid="match-top">
          <div className="flex items-center justify-between">
            <h2 className="gold-rule font-display text-2xl font-semibold">{t.match_top_title}</h2>
            <Link href={searchHref({}, { sort: "match" })} className="text-sm font-medium text-primary hover:underline">{t.match_see_all}</Link>
          </div>
          {top.length === 0 ? <p className="card mt-5 p-6 text-muted">{t.match_top_empty}</p> : (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{top.map((c) => <ListingCard key={c.id} c={c} t={t} lang={lang} signedIn returnTo="/match" />)}</div>
          )}
        </section>
      )}
      <p className="mt-8 text-xs text-muted">{t.fs_disclaimer}</p>
    </div>
  );
}
