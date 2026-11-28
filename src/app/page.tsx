import Link from "next/link";
import { ArrowRight, BadgeCheck, Bot, Building2, Compass, Crown, Landmark, RefreshCcw, ShieldCheck, Sparkles } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { brandImageUrl } from "@/lib/brand/brand";
import type { Dict } from "@/lib/i18n/dict";

type Sample = {
  title: { th: string; en: string };
  price: string;
  meta: { th: string; en: string };
  score: number;
  parts: [number, number, number, number];
  tone: [string, string];
  kind: "house" | "condo" | "villa";
};

// ข้อมูลตัวอย่างสำหรับพิสูจน์หน้าตา (เฟส 0) — ทรัพย์จริงเริ่มเฟส 2
const SAMPLES: Sample[] = [
  {
    title: { th: "บ้านเดี่ยว 2 ชั้น นนทบุรี", en: "2-storey house, Nonthaburi" },
    price: "฿4,290,000",
    meta: { th: "56 ตร.ว. · 3 ห้องนอน · หันหน้าตะวันออกเฉียงใต้", en: "224 m² land · 3 bed · faces south-east" },
    score: 92,
    parts: [96, 90, 88, 94],
    tone: ["#5f7f68", "#c9c2a7"],
    kind: "house",
  },
  {
    title: { th: "คอนโดริมแม่น้ำ เจริญกรุง", en: "Riverside condo, Charoen Krung" },
    price: "฿8,900,000",
    meta: { th: "72 ตร.ม. · ชั้น 28 · วิวแม่น้ำ", en: "72 m² · 28th floor · river view" },
    score: 86,
    parts: [88, 84, 90, 82],
    tone: ["#2f4f6b", "#b9c6cf"],
    kind: "condo",
  },
  {
    title: { th: "พูลวิลล่า เชิงทะเล ภูเก็ต", en: "Pool villa, Cherngtalay Phuket" },
    price: "฿24,500,000",
    meta: { th: "3 ห้องนอน · สระส่วนตัว · ลีสโฮลด์/ฟรีโฮลด์", en: "3 bed · private pool · lease/freehold" },
    score: 81,
    parts: [78, 85, 84, 80],
    tone: ["#2f6b66", "#d7cfb4"],
    kind: "villa",
  },
];

function Illustration({ kind, tone }: { kind: Sample["kind"]; tone: [string, string] }) {
  const gold = "#E9C97A";
  return (
    <svg viewBox="0 0 400 220" className="h-full w-full" role="img" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`g-${kind}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={tone[0]} />
          <stop offset="1" stopColor={tone[1]} />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill={`url(#g-${kind})`} />
      <circle cx="320" cy="58" r="26" fill={gold} opacity="0.35" />
      {kind === "house" && (
        <g fill="none" stroke={gold} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M110 170V105l70-45 70 45v65" />
          <path d="M95 112l85-60 85 60" />
          <rect x="160" y="125" width="40" height="45" />
          <rect x="125" y="112" width="24" height="22" />
          <rect x="212" y="112" width="24" height="22" />
          <path d="M60 170h280" />
        </g>
      )}
      {kind === "condo" && (
        <g fill="none" stroke={gold} strokeWidth="2.2">
          <rect x="150" y="40" width="70" height="130" />
          <rect x="230" y="75" width="50" height="95" />
          {[55, 75, 95, 115, 135].map((y) => (
            <path key={y} d={`M162 ${y}h46`} />
          ))}
          <path d="M60 170h280M70 190c40-10 80 10 120 0s80-10 140 0" />
        </g>
      )}
      {kind === "villa" && (
        <g fill="none" stroke={gold} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M90 140l60-35h120l40 35" />
          <path d="M110 140v28h190v-28" />
          <rect x="180" y="146" width="40" height="22" />
          <path d="M70 185h260" />
          <path d="M100 196c25-6 50 6 75 0s50-6 75 0 50 6 75 0" />
          <path d="M320 168c0-30 8-55 20-70M340 98c-12 4-22 2-30-4M340 98c4 10 2 20-4 26" />
        </g>
      )}
    </svg>
  );
}

function ScoreRing({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="grid size-[84px] shrink-0 place-items-center rounded-full"
      style={{ background: `conic-gradient(var(--c-primary) ${value}%, var(--c-primary-soft) 0)` }}
      aria-label={`${label} ${value}`}
    >
      <div className="grid size-[68px] place-items-center rounded-full bg-surface text-center leading-none">
        <span>
          <b className="block font-display text-[28px] font-bold text-ink">{value}</b>
          <span className="text-[7px] font-semibold tracking-wider text-muted">{label}</span>
        </span>
      </div>
    </div>
  );
}

function SampleCard({ s, t, lang }: { s: Sample; t: Dict; lang: "th" | "en" }) {
  const labels = [t.scoreDirection, t.scoreElement, t.scoreLocation, t.scoreInterior];
  return (
    <article className="card overflow-hidden transition-transform duration-500 hover:-translate-y-1">
      <div className="relative h-48">
        <Illustration kind={s.kind} tone={s.tone} />
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/60 bg-navy/85 px-2.5 py-1 text-[11px] text-gold-light">
            <BadgeCheck aria-hidden className="size-3.5" /> {t.badgeTitleVerified}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/60 bg-navy/85 px-2.5 py-1 text-[11px] text-gold-light">
            <ShieldCheck aria-hidden className="size-3.5" /> {t.badgeOwnerVerified}
          </span>
        </div>
        <span className="absolute right-3 top-3 rounded-full bg-bg/90 px-2.5 py-1 text-[11px] font-semibold text-muted">{t.sample}</span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold">{s.title[lang]}</h3>
            <p className="font-display text-3xl font-bold text-ink">{s.price}</p>
            <p className="text-sm text-muted">{s.meta[lang]}</p>
          </div>
          <ScoreRing value={s.score} label={t.matchScore} />
        </div>
        <ul className="mt-4 space-y-2.5">
          {s.parts.map((v, i) => (
            <li key={i} className="text-sm">
              <div className="flex justify-between">
                <span className="text-muted">{labels[i]}</span>
                <b>{v}</b>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-primary-soft">
                <div className="h-full rounded-full bg-primary" style={{ width: `${v}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export default async function HomePage() {
  const { t, lang, brand } = await getT();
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
      <section className="navy-hero relative overflow-hidden px-4 pt-10 pb-14 text-center md:px-10 md:pt-14 md:pb-20">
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

        {/* ───────── Featured (sample) ───────── */}
        <section className="pb-12 md:pb-16">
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
            {SAMPLES.map((s) => (
              <SampleCard key={s.kind} s={s} t={t} lang={lang} />
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">{t.disclaimerFengShui}</p>
        </section>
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
