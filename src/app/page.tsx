import { ProviderInvite } from "@/components/services/ProviderInvite";
import Link from "next/link";
import { AiLoginNote } from "@/components/AiLoginNote";
import { getUser } from "@/lib/auth/server";
import { ArrowRight, BadgeCheck, Bot, Building2, Camera, Compass, Crown, Hammer, Landmark, RefreshCcw, Scale, ScanSearch, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { brandImageUrl } from "@/lib/brand/brand";
import type { Dict, UiLang } from "@/lib/i18n/dict";
import { parseSearchParams, searchListings } from "@/lib/listings/search";
import { ListingCard } from "@/components/listings/ListingCard";
import { featureEnabled } from "@/lib/flags/server";
import { loadTypes, visibleTypes } from "@/lib/services/server";
import { isRequestable } from "@/lib/services/rules";
import { fmt } from "@/lib/i18n/dict";

/** ประกาศแนะนำ: ข้อมูลจริงจากฐานข้อมูล (Boost ขึ้นก่อน แล้วเรียงตามล่าสุด) — ไม่มีประกาศ = ไม่แสดงส่วนนี้ */
async function FeaturedReal({ t, lang, ui }: { t: Dict; lang: "th" | "en"; ui: UiLang }) {
  const { items } = await searchListings(parseSearchParams({}), ui, null);
  const cards = items.slice(0, 6);
  if (cards.length === 0) return null;
  return (
    <section className="pb-12 md:pb-16" data-testid="home-featured">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{t.featuredTitle}</h2>
          <p className="mt-3 text-muted">{t.featuredSubtitle}</p>
        </div>
        <Link href="/search" className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary">
          {t.navSearch} <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => <ListingCard key={c.id} c={c} t={t} lang={lang} signedIn={false} favorite={false} returnTo="/" />)}
      </div>
      <p className="mt-4 text-xs text-muted">{t.disclaimerFengShui}</p>
    </section>
  );
}

const SERVICE_GROUP_ICONS = [ScanSearch, Scale, Hammer, Truck, Sparkles, Camera];

/** บริการที่เปิดให้ทุกคนใช้ได้จริง แยก 6 กลุ่ม + ประโยชน์ที่ลูกค้าได้ — ปิดฟีเจอร์ services หรือไม่มีบริการที่เปิด = ไม่แสดงส่วนนี้ */
async function HomeServices({ t }: { t: Dict }) {
  if (!(await featureEnabled("services"))) return null;
  let types: Awaited<ReturnType<typeof loadTypes>> = [];
  try { types = (await visibleTypes(await loadTypes(), null)).filter(isRequestable); } catch { return null; }
  if (types.length === 0) return null;
  const tt = t as Record<string, string>;
  const groups = [1, 2, 3, 4, 5, 6].map((g) => ({ g, n: types.filter((x) => x.group_no === g).length })).filter((x) => x.n > 0);
  return (
    <section className="pb-12 md:pb-16" data-testid="home-services" aria-labelledby="home-svc-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="home-svc-h" className="gold-rule font-display text-3xl font-semibold md:text-4xl">{t.h_svc_title}</h2>
          <p className="mt-3 text-muted">{t.h_svc_sub}</p>
        </div>
        <Link href="/services" className="btn btn-primary min-h-11 px-6" data-testid="home-services-cta">
          {t.h_svc_cta} <span className="text-xs opacity-80">({fmt(t.h_svc_n, { n: types.length })})</span> <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map(({ g, n }) => {
          const Icon = SERVICE_GROUP_ICONS[g - 1];
          return (
            <li key={g}>
              <Link href={`/services#g${g}`} className="card group flex h-full flex-col p-5 transition-colors hover:border-gold" data-testid="home-service-group" data-group={g}>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary"><Icon aria-hidden className="size-6" strokeWidth={1.6} /></span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">{fmt(t.h_svc_n, { n })}</span>
                </div>
                <h3 className="mt-4 font-semibold leading-snug">{tt[`s12_group_${g}`]}</h3>
                <p className="mt-1.5 text-sm text-muted">{tt[`h_svc_g${g}`]}</p>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted">{t.h_svc_foot}</p>
      <ProviderInvite t={t} where="home" />
    </section>
  );
}

export default async function HomePage() {
  const { t, lang, ui, brand } = await getT();
  const showAiNote = (await featureEnabled("ai_chat")) && !(await getUser());
  const collections = [
    { icon: RefreshCcw, title: t.colSecondHand, desc: t.colSecondHandDesc, href: "/search?type=resale" },
    { icon: Landmark, title: t.colBank, desc: t.colBankDesc, href: "/search?type=npa" },
    { icon: Compass, title: t.colFengShui, desc: t.colFengShuiDesc, href: "/search?fs=85" },
    { icon: Crown, title: t.colLuxury, desc: t.colLuxuryDesc, href: "/search?type=luxury" },
  ];
  const steps = [
    { n: "01", title: t.how1Title, desc: t.how1Desc },
    { n: "02", title: t.how2Title, desc: t.how2Desc },
    { n: "03", title: t.how3Title, desc: t.how3Desc },
  ];
  const trust = [
    { icon: BadgeCheck, title: t.trust1Title, desc: t.trust1Desc },
    { icon: RefreshCcw, title: t.trust2Title, desc: t.trust2Desc },
    { icon: ShieldCheck, title: t.trust3Title, desc: t.trust3Desc },
    { icon: Bot, title: t.trust4Title, desc: t.trust4Desc },
  ];

  return (
    <div>
      {/* ───────── Hero ───────── */}
      <section className="navy-hero relative isolate overflow-hidden px-4 pt-10 pb-14 text-center md:px-10 md:pt-14 md:pb-24">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/home/hero.webp"
          srcSet="/images/home/hero-sm.webp 960w, /images/home/hero.webp 1920w"
          sizes="100vw"
          alt=""
          aria-hidden
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-navy/80 via-navy/60 to-navy-deep/90" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={brandImageUrl("logo", brand)} alt={brand.nameEn} className="mx-auto hidden h-36 w-auto md:block" />
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.22em] text-gold md:mt-6">{t.heroEyebrow}</p>
        <h1 className="mx-auto mt-4 max-w-4xl font-display text-[2.4rem] font-semibold leading-[1.15] text-on-navy md:text-6xl">
          {t.heroTitleA} <span className="gold-text">{t.heroTitleB}</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-on-navy-muted md:text-lg">{t.heroSubtitle}</p>

        <form action="/search" className="mx-auto mt-8 max-w-2xl">
          <div className="mb-3 flex justify-center gap-2" role="group">
            {[t.modeBuy, t.modeRent, t.modeInvest].map((m, i) => (
              <label key={m} className="cursor-pointer">
                <input type="radio" name="mode" value={["buy", "rent", "invest"][i]} defaultChecked={i === 0} className="peer sr-only" />
                <span className="inline-flex min-h-10 items-center rounded-full border border-gold/40 px-5 text-sm text-on-navy-muted transition-colors peer-checked:border-transparent peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-gold">
                  {m}
                </span>
              </label>
            ))}
          </div>
          <div className="flex gap-2 rounded-full bg-surface p-1.5 shadow-2xl">
            <input name="q" aria-label={t.searchButton} placeholder={t.searchPlaceholder} className="min-w-0 flex-1 rounded-full bg-transparent px-4 text-ink outline-none placeholder:text-muted" />
            <button className="btn gold-bg btn-gold shrink-0 px-6">{t.searchButton}</button>
          </div>
        </form>
        {showAiNote && <div className="mt-5 px-1"><AiLoginNote t={t} next="/" tone="navy" /></div>}
      </section>

      <div className="mx-auto max-w-6xl px-4 md:px-8">
        {/* ───────── Collections ───────── */}
        <section className="py-12 md:py-16">
          <h2 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{t.collectionsTitle}</h2>
          <p className="mt-3 text-muted">{t.collectionsSubtitle}</p>
          <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {collections.map((c) => (
              <Link key={c.title} href={c.href} className="card group flex min-h-36 flex-col justify-between p-5 transition-colors hover:border-gold">
                <c.icon aria-hidden className="size-7 text-gold-ink" strokeWidth={1.5} />
                <div>
                  <h3 className="mt-4 font-semibold leading-snug">{c.title}</h3>
                  <p className="mt-1 text-sm text-muted">{c.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <FeaturedReal t={t} lang={lang} ui={ui} />

        {/* ───────── Services ───────── */}
        <HomeServices t={t} />
      </div>

      {/* ───────── How matching works ───────── */}
      <section className="navy-hero px-4 py-14 md:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          <Sparkles aria-hidden className="size-7 text-gold" strokeWidth={1.5} />
          <h2 className="mt-3 font-display text-3xl font-semibold text-on-navy md:text-5xl">{t.howTitle}</h2>
          <p className="mt-4 max-w-2xl text-on-navy-muted md:text-lg">{t.howSubtitle}</p>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="rounded-3xl border border-gold/25 bg-white/5 p-6">
                <span className="gold-text font-display text-4xl font-bold">{s.n}</span>
                <h3 className="mt-3 text-lg font-semibold text-on-navy">{s.title}</h3>
                <p className="mt-2 text-sm text-on-navy-muted">{s.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 md:px-8">
        {/* ───────── Trust ───────── */}
        <section className="py-12 md:py-16">
          <h2 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{t.trustTitle}</h2>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trust.map((x) => (
              <div key={x.title} className="card p-6">
                <div className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                  <x.icon aria-hidden className="size-6" strokeWidth={1.6} />
                </div>
                <h3 className="mt-4 font-semibold">{x.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{x.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ───────── Owner CTA ───────── */}
        <section className="pb-14 md:pb-20">
          <div className="flex flex-col items-start gap-6 rounded-3xl bg-primary p-8 text-on-primary md:flex-row md:items-center md:justify-between md:p-12">
            <div className="max-w-xl">
              <Building2 aria-hidden className="size-8 text-gold-light" strokeWidth={1.5} />
              <h2 className="mt-3 font-display text-3xl font-semibold md:text-4xl">{t.ctaOwnerTitle}</h2>
              <p className="mt-3 text-on-primary/85">{t.ctaOwnerDesc}</p>
            </div>
            <Link href="/owner/new" className="btn gold-bg btn-gold px-8">
              {t.ctaOwnerButton} <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </section>
      </div>

      <footer className="bg-navy px-4 py-10 text-center text-sm text-on-navy-muted">
        <p className="font-display text-2xl text-gold-light">{brand.nameEn}</p>
        <p className="mt-1 tracking-[0.2em] text-xs uppercase">{brand.tagline}</p>
        <p className="mt-4">© {new Date().getFullYear()} {brand.nameEn} · {t.footerRights}</p>
      </footer>
    </div>
  );
}
