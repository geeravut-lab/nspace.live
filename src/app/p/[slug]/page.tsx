import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bath, BedDouble, Calendar, Car, Compass, Layers, MapPin, Ruler, ShieldCheck, TrendingDown } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getListingBySlug, getSimilar, imageUrls, priceDrop } from "@/lib/listings/detail";
import { formatThb, compassLabel, sqwToRaiNganWa, pickDisplayOffer, priceLabel } from "@/lib/listings/format";
import { lbl, units } from "@/lib/listings/labels";
import { provinceName } from "@/lib/geo/provinces";
import { fmt } from "@/lib/i18n/dict";
import { hasField } from "@/lib/listings/constants";
import { Gallery } from "@/components/listings/Gallery";
import { OfferTabs } from "@/components/listings/OfferTabs";
import { EmbedTabs } from "@/components/listings/EmbedTabs";
import { RecordView } from "@/components/listings/RecordView";
import { CompareButton, FavoriteButton, ShareButton } from "@/components/listings/ListingActions";
import { ListingCard } from "@/components/listings/ListingCard";
import { MapViewLazy } from "@/components/listings/MapLazy";
import { FengShuiPanel } from "@/components/listings/FengShuiPanel";
import { FacingCheck } from "@/components/compass/FacingCheck";
import { facingKind, sectionOn } from "@/lib/listings/facing";
import { attachMatch, matchReport } from "@/lib/fengshui/match";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { AiAnalysis } from "@/components/listings/AiAnalysis";
import { featureEnabled } from "@/lib/flags/server";
import { ContactPanel } from "@/components/listings/ContactPanel";
import { TrustBadgesView } from "@/components/listings/TrustBadges";
import { LivingPanel } from "@/components/listings/LivingPanel";
import { AvmPanel } from "@/components/listings/AvmPanel";
import { pickText } from "@/lib/listings/text";
import { AvatarPanel } from "@/components/listings/AvatarPanel";
import { loadTakra } from "@/lib/takra/server";
import { estimate, type Comp } from "@/lib/avm";
import { LivingBurden } from "@/components/listings/LivingBurden";
import { ListingMortgage } from "@/components/calc/ListingMortgage";
import { isRequestable } from "@/lib/services/rules";
import { ListingServices, suggestionCodes } from "@/components/services/ListingServices";
import { loadTypes, visibleTypes } from "@/lib/services/server";
import { badgesForListing } from "@/lib/trust/server";
import { getSurroundings } from "@/lib/living/server";
import { livingScore, type LivingInput } from "@/lib/living/score";
import { loadRates } from "@/lib/calc/server";

export const maxDuration = 30; // ให้งานเบื้องหลัง (ดึง OSM) มีเวลาพอหลังตอบหน้า

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await getListingBySlug(slug);
  if (!d) return { title: "404" };
  const { lang, ui } = await getT();
  const l = d.listing;
  const title = pickText({ th: l.title_th, en: l.title_en, zh: l.title_zh }, ui);
  const desc = pickText({ th: l.description_th, en: l.description_en, zh: l.description_zh }, ui).replace(/\s+/g, " ").slice(0, 160);
  const cover = imageUrls(d.media)[0]?.full;
  const live = ["published", "reserved", "sold", "rented"].includes(l.status) && !l.deleted_at;
  return {
    title, description: desc, alternates: { canonical: `${SITE}/p/${l.slug}` },
    robots: live && !l.off_market ? undefined : { index: false },
    openGraph: { title, description: desc, type: "website", url: `${SITE}/p/${l.slug}`, images: cover ? [{ url: cover, width: 1920 }] : undefined },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getListingBySlug(slug);
  if (!d) notFound();
  const { t, lang, ui } = await getT();
  const user = await getUser();
  const l = d.listing;
  const isLive = ["published", "reserved", "sold", "rented"].includes(l.status) && !l.deleted_at;
  const title = pickText({ th: l.title_th, en: l.title_en, zh: l.title_zh }, ui) || t.own_unsaved_title;
  const description = pickText({ th: l.description_th, en: l.description_en, zh: l.description_zh }, ui);
  const images = imageUrls(d.media);
  const embeds = d.media.filter((m) => (m.kind === "video" || m.kind === "tour360") && m.url).map((m) => ({ id: m.id, kind: m.kind as "video" | "tour360", url: m.url! }));
  const place = [l.subdistrict, l.district, provinceName(l.province, lang)].filter(Boolean).join(", ");
  const [similarRaw, fav, report, badges, surroundings, rates, reviewsRes] = await Promise.all([
    getSimilar(l, ui),
    user ? (await supabaseServer()).from("favorites").select("listing_id").eq("listing_id", l.id).maybeSingle().then((r) => Boolean(r.data)) : Promise.resolve(false),
    matchReport(l.id, user?.id ?? null),
    badgesForListing(l),
    isLive ? getSurroundings(l.id, l.lat, l.lng) : Promise.resolve(null),
    loadRates(),
    (await supabaseServer()).from("listing_reviews").select("rating, comment, created_at").eq("listing_id", l.id).eq("status", "published").order("created_at", { ascending: false }).limit(20),
  ]);
  const reviews = reviewsRes.data ?? [];
  const { data: liveRows } = await (await supabaseServer()).from("live_sessions").select("id, title, starts_at, platform, url").eq("listing_id", l.id).in("status", ["scheduled", "live"]).order("starts_at").limit(3);
  const avgRating = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : null;
  const livingBase: LivingInput = {
    surroundings, floodRisk: (l.flood_risk as LivingInput["floodRisk"]) ?? null, noise: (l.noise_level as LivingInput["noise"]) ?? null, condition: (l.building_condition as LivingInput["condition"]) ?? null,
  };
  const living = livingScore(livingBase);
  const salePrice = d.offers.find((o) => o.offer_type === "sale")?.price_thb ?? null;
  // ประมาณราคาตลาดเบื้องต้น: เทียบทรัพย์ประเภท/จังหวัดเดียวกันที่ประกาศขาย (ต้องมีอย่างน้อย 3 รายการ)
  let avm: ReturnType<typeof estimate> = null;
  if (isLive && salePrice && l.province) {
    const { data: cr } = await (await supabaseServer()).from("listings").select("id, district, usable_area_sqm, land_area_sqw, listing_offers!inner(price_thb, offer_type, active)").eq("property_type", l.property_type).eq("province", l.province).eq("off_market", false).in("status", ["published", "reserved"]).is("deleted_at", null).eq("listing_offers.offer_type", "sale").eq("listing_offers.active", true).limit(300);
    const comps: Comp[] = ((cr ?? []) as unknown as { id: string; district: string | null; usable_area_sqm: number | null; land_area_sqw: number | null; listing_offers: { price_thb: number }[] }[]).map((c) => ({ id: c.id, district: c.district, areaSqm: c.usable_area_sqm == null ? null : Number(c.usable_area_sqm), areaSqw: c.land_area_sqw == null ? null : Number(c.land_area_sqw), priceThb: Number(c.listing_offers[0]?.price_thb ?? 0) }));
    avm = estimate({ id: l.id, type: l.property_type, district: l.district, areaSqm: l.usable_area_sqm == null ? null : Number(l.usable_area_sqm), areaSqw: l.land_area_sqw == null ? null : Number(l.land_area_sqw), priceThb: Number(salePrice) }, comps);
  }
  const similar = await attachMatch(similarRaw, user?.id ?? null);
  const servicesOn = isLive && (await featureEnabled("services"));
  // ค่านายหน้าสำเร็จรูป (13-F): เปิดเผยแก่ผู้เข้าชมว่าประกาศนี้มีข้อตกลงค่านายหน้ากับ NSpace (ไม่แสดงตัวเลข) — ทนช่วง migration
  let dealNote = false;
  if (isLive && (await featureEnabled("deals"))) {
    try {
      const { data: cm } = await supabaseAdmin().from("listing_commissions").select("listing_id").eq("listing_id", l.id).eq("status", "active").maybeSingle();
      dealNote = Boolean(cm);
    } catch { dealNote = false; }
  }
  const serviceTypes = servicesOn ? await visibleTypes(await loadTypes(), user?.id ?? null) : [];
  const aiFlag = isLive && (await featureEnabled("ai_chat"));
  const aiOn = aiFlag && sectionOn(l, "show_ai_analysis");   // บทวิเคราะห์ AI: ผู้ลงประกาศเปิด/ปิดต่อทรัพย์ได้
  // อวตาร AI/TAKRA: ฝังห้องเมื่อตั้งโหมด embed; ห้องไม่พร้อม/ปิด → โหมดสำรอง (ผู้ช่วย AI) ตามที่แอดมินติ๊กไว้
  const [avatarFlag, takra] = isLive ? await Promise.all([featureEnabled("avatar_live"), loadTakra()]) : [false, null];
  const avatarOn = avatarFlag && sectionOn(l, "show_avatar");
  const avatarEmbed = avatarOn && takra?.mode === "embed" ? takra.embedUrl : null;
  const avatarFallback = avatarOn && !avatarEmbed && Boolean(takra?.fallbackAssistant) && aiFlag;

  const mainOffer = pickDisplayOffer(d.offers);
  const drop = mainOffer ? priceDrop(d.history, mainOffer.offer_type, mainOffer.price_thb) : null;
  const facts: { icon: typeof Ruler; label: string; value: string }[] = [];
  if (l.usable_area_sqm) facts.push({ icon: Ruler, label: t.f_area_usable, value: `${Number(l.usable_area_sqm).toLocaleString()} ${t.d_sqm}` });
  if (l.land_area_sqw) {
    const r = sqwToRaiNganWa(Number(l.land_area_sqw));
    facts.push({ icon: Layers, label: t.f_area_land, value: `${Number(l.land_area_sqw).toLocaleString()} ${t.d_wa}${r.rai ? ` (${r.rai}-${r.ngan}-${r.wa} ${t.d_rai})` : ""}` });
  }
  if (l.bedrooms != null && hasField(l.property_type, "bedrooms")) facts.push({ icon: BedDouble, label: t.f_bedrooms, value: String(l.bedrooms) });
  if (l.bathrooms != null && hasField(l.property_type, "bathrooms")) facts.push({ icon: Bath, label: t.f_bathrooms, value: String(l.bathrooms) });
  if (l.floor_number != null && hasField(l.property_type, "floor_number")) facts.push({ icon: Layers, label: t.d_floor_of, value: String(l.floor_number) });
  if (l.floors != null && hasField(l.property_type, "floors")) facts.push({ icon: Layers, label: t.f_floors, value: String(l.floors) });
  if (l.parking != null) facts.push({ icon: Car, label: t.f_parking, value: fmt(t.d_parking_n, { n: l.parking }) });
  if (l.year_built) facts.push({ icon: Calendar, label: t.f_year_built, value: String(l.year_built) });
  const dir = compassLabel(l.facing_deg);
  const kind = facingKind(l.property_type);
  const facingCheckOn = dir && sectionOn(l, "show_compass") ? await featureEnabled("feng_shui") : false;
  if (dir) facts.push({ icon: Compass, label: t[`fck_${kind}_fact` as const], value: lbl(t, "dir_", dir) });
  if (l.furnished) facts.push({ icon: ShieldCheck, label: t.f_furnished, value: lbl(t, "furnished_", l.furnished) });
  if (l.tenure) facts.push({ icon: ShieldCheck, label: t.f_tenure, value: lbl(t, "tenure_", l.tenure) });
  if (l.foreign_quota != null && hasField(l.property_type, "foreign_quota")) facts.push({ icon: ShieldCheck, label: t.f_foreign_quota, value: l.foreign_quota ? "✓" : "✗" });

  const statusBanner = !isLive ? t.d_status_draft : l.status === "sold" ? t.d_status_sold : l.status === "rented" ? t.d_status_rented : l.status === "reserved" ? t.d_status_reserved : null;
  const circle = l.lat != null && l.lng != null ? (l.location_precision === "approx" ? { lat: l.lat, lng: l.lng, radiusM: 300 } : null) : null;
  const pins = l.lat != null && l.lng != null && l.location_precision === "exact" ? [{ id: l.id, lat: l.lat, lng: l.lng, label: title }] : [];

  const jsonLd = {
    "@context": "https://schema.org", "@type": "RealEstateListing", name: title, description: description.slice(0, 300), url: `${SITE}/p/${l.slug}`,
    image: images.slice(0, 5).map((i) => i.full), datePosted: l.published_at ?? undefined, dateModified: l.updated_at,
    ...(mainOffer ? { offers: { "@type": "Offer", price: mainOffer.price_thb, priceCurrency: "THB" } } : {}),
    contentLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressRegion: provinceName(l.province, "en"), addressCountry: "TH" } },
  };

  return (
    <article className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10" data-testid="listing-page" data-status={l.status}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {isLive && <RecordView id={l.id} />}
      <nav aria-label="breadcrumb" className="mb-4 text-sm text-muted"><Link href="/search" className="hover:text-primary">{t.d_breadcrumb_search}</Link> / {lbl(t, "type_", l.property_type)}{l.province ? <> / <Link href={`/search?province=${l.province}`} className="hover:text-primary">{provinceName(l.province, lang)}</Link></> : null}</nav>
      {statusBanner && <p role="status" className={`mb-4 rounded-2xl px-4 py-3 text-sm font-medium ${isLive ? "bg-gold-light/60 text-navy" : "border border-gold bg-surface-2"}`} data-testid="status-banner">{statusBanner}</p>}

      <Gallery images={images} title={title} t={t} />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-8">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-navy px-3 py-1 text-xs font-medium text-gold-light">{lbl(t, "source_", l.source_type)}</span>
              <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">{lbl(t, "type_", l.property_type)}</span>
              {drop && <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success" data-testid="price-drop"><TrendingDown aria-hidden className="size-3.5" />{t.d_price_drop} {drop.pct}%</span>}
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight md:text-5xl" data-testid="listing-title">{title}</h1>
            {place && <p className="mt-2 flex items-center gap-1.5 text-muted"><MapPin aria-hidden className="size-4" />{place}{l.project_name ? ` · ${l.project_name}` : ""}</p>}
          </header>

          <TrustBadgesView t={t} lang={lang} b={badges} />

          <OfferTabs offers={d.offers} t={t} lang={lang} hiddenNote={!isLive || user?.id === l.owner_id} />
          {dealNote && <p role="note" className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink" data-testid="deal-public-note">{t.dl_public_note}</p>}

          {facts.length > 0 && (
            <section aria-label={t.d_facts}>
              <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_facts}</h2>
              <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3" data-testid="facts">
                {facts.map((f) => (<div key={f.label} className="rounded-2xl border border-line p-3"><dt className="flex items-center gap-1.5 text-xs text-muted"><f.icon aria-hidden className="size-4" />{f.label}</dt><dd className="mt-1 font-semibold">{f.value}</dd></div>))}
              </dl>
            </section>
          )}

          {description && (
            <section>
              <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_description}</h2>
              <p className="mt-5 whitespace-pre-line leading-[1.85] text-ink/90" data-testid="description">{description}</p>
            </section>
          )}

          {l.amenities.length > 0 && (
            <section>
              <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_amenities}</h2>
              <ul className="mt-5 flex flex-wrap gap-2">{l.amenities.map((a) => (<li key={a} className="rounded-full bg-primary-soft px-3 py-1.5 text-sm text-primary">{lbl(t, "amenity_", a)}</li>))}</ul>
            </section>
          )}

          {report?.hasData && sectionOn(l, "show_fengshui") && <FengShuiPanel t={t} lang={lang} slug={l.slug} result={report.result} personal={report.personal} signedIn={Boolean(user)} />}

          {facingCheckOn && dir && <FacingCheck t={t} kind={kind} listedDeg={Number(l.facing_deg)} listedLabel={lbl(t, "dir_", dir)} />}

          {aiOn && <AiAnalysis t={t} slug={l.slug} signedIn={Boolean(user)} />}

          {(avatarEmbed || avatarFallback) && <AvatarPanel t={t} ui={ui} title={title} embedUrl={avatarEmbed} assistant={aiFlag} signedIn={Boolean(user)} slug={l.slug} />}

          {avm && <AvmPanel t={t} lang={lang} r={avm} />}

          {isLive && (
            <LivingPanel t={t} result={living} s={surroundings}>
              {salePrice != null && <LivingBurden t={t} base={livingBase} price={Number(salePrice)} rate={rates.default_interest_pct} />}
            </LivingPanel>
          )}

          {isLive && salePrice != null && Number(salePrice) > 0 && <ListingMortgage t={t} lang={lang} rates={rates} price={Number(salePrice)} propertyType={l.property_type} referralHref={serviceTypes.some((x) => x.code === "loan_referral" && isRequestable(x)) ? `/services/loan_referral?listing=${l.id}` : null} />}

          {servicesOn && <ListingServices t={t} ui={ui} types={serviceTypes} listingId={l.id} codes={suggestionCodes({ propertyType: l.property_type, sourceType: l.source_type, offerTypes: d.offers.map((o) => o.offer_type), isOwner: user?.id === l.owner_id })} />}

          <EmbedTabs items={embeds} t={t} />

          {l.lat != null && l.lng != null && (
            <section>
              <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_location}</h2>
              <div className="mt-5"><MapViewLazy circle={circle} pins={pins} className="h-72 w-full overflow-hidden rounded-2xl md:h-96" label={t.d_location} /></div>
              {l.location_precision === "approx" && <p className="mt-2 text-xs text-muted">{t.d_location_approx}</p>}
            </section>
          )}

          {d.history.length > 1 && (
            <section>
              <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_price_history}</h2>
              <table className="mt-5 w-full text-sm" data-testid="price-history">
                <tbody>
                  {d.history.slice(0, 8).map((h, k) => (<tr key={k} className="border-b border-line"><td className="py-2 text-muted">{new Date(h.at).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB")}</td><td className="py-2">{lbl(t, "offer_", h.offer_type).split(" (")[0]}</td><td className="py-2 text-right font-medium">{formatThb(h.price_thb, lang)}</td></tr>))}
                </tbody>
              </table>
            </section>
          )}
          {(liveRows ?? []).length > 0 && (
            <section aria-labelledby="lv-h" data-testid="listing-live">
              <h2 id="lv-h" className="gold-rule font-display text-2xl font-semibold">{t.lv_schedule}</h2>
              <ul className="mt-5 space-y-2">{(liveRows ?? []).map((x) => <li key={x.id} className="card p-3 text-sm"><b>{x.title}</b> · {new Date(x.starts_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}{x.url && <> · <a href={x.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{t.lv_join}</a></>}</li>)}</ul>
            </section>
          )}

          <section aria-labelledby="rv-h" data-testid="reviews">
            <h2 id="rv-h" className="gold-rule font-display text-2xl font-semibold">{t.rv_title}</h2>
            {reviews.length === 0 ? <p className="mt-5 text-sm text-muted" data-testid="rv-none">{t.rv_none}</p> : (
              <>
                <p className="mt-5 text-sm">{t.rv_avg}: <b data-testid="rv-avg">{avgRating!.toFixed(1)}</b> / 5 ({reviews.length})</p>
                <ul className="mt-3 space-y-3">{reviews.map((r, k) => <li key={k} className="rounded-2xl border border-line p-3 text-sm" data-testid="review"><span aria-label={`${r.rating}/5`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>{r.comment && <p className="mt-1">{r.comment}</p>}</li>)}</ul>
              </>
            )}
          </section>
          <p className="text-xs text-muted">{t.d_disclaimer}</p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="card p-5">
            {mainOffer && <p className="font-display text-3xl font-bold">{priceLabel(mainOffer, lang, units(t))}</p>}
            <h2 className="mt-3 font-semibold">{t.d_contact_title}</h2>
            <div className="mt-3">
              <ContactPanel t={t} listingId={l.id} slug={l.slug} signedIn={Boolean(user)} isOwner={user?.id === l.owner_id} open={["published", "reserved"].includes(l.status) && !l.deleted_at}
                offerTypes={d.offers.filter((o) => o.offer_type !== "rent_short").map((o) => o.offer_type)} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {isLive && <FavoriteButton listingId={l.id} initial={fav} signedIn={Boolean(user)} t={t} variant="full" returnTo={`/p/${l.slug}`} />}
              {isLive && <CompareButton listingId={l.id} t={t} variant="full" />}
              <ShareButton title={title} t={t} />
            </div>
            {d.history.length > 0 && l.last_confirmed_at && <p className="mt-4 text-xs text-muted">{t.d_confirmed} {new Date(l.last_confirmed_at).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB")}</p>}
            <p className="mt-1 text-xs text-muted">{t.d_updated} {new Date(l.updated_at).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB")}</p>
          </div>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="gold-rule font-display text-2xl font-semibold">{t.d_similar}</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{similar.map((c) => <ListingCard key={c.id} c={c} t={t} lang={lang} signedIn={Boolean(user)} returnTo={`/p/${l.slug}`} />)}</div>
        </section>
      )}
    </article>
  );
}
