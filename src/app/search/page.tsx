import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutGrid, Map as MapIcon, SlidersHorizontal } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { parseSearchParams, searchHref, searchListings } from "@/lib/listings/search";
import { PROPERTY_TYPES, SOURCE_TYPES } from "@/lib/listings/constants";
import { lbl } from "@/lib/listings/labels";
import { PROVINCES, provinceByKey } from "@/lib/geo/provinces";
import { ListingCard } from "@/components/listings/ListingCard";
import { MapViewLazy } from "@/components/listings/MapLazy";
import { fengShuiOn } from "@/lib/fengshui/match";
import { NlSearch } from "./NlSearch";
import { AiLoginNote } from "@/components/AiLoginNote";
import { featureEnabled } from "@/lib/flags/server";
import { PageHeader } from "@/components/PageHeader";
import { after } from "next/server";
import { headers } from "next/headers";
import { trackImpressions, trackUsage } from "@/lib/usage/server";
import { priceBand } from "@/lib/usage/keys";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s_title, description: t.appDescription };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const sp = parseSearchParams(raw);
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  const matchOn = await fengShuiOn();
  const aiOn = await featureEnabled("ai_chat");
  const { items, total, pageSize } = await searchListings(sp, ui, user?.id ?? null);

  let favs = new Set<string>();
  if (user && items.length) {
    const { data } = await (await supabaseServer()).from("favorites").select("listing_id").in("listing_id", items.map((i) => i.id));
    favs = new Set((data ?? []).map((f) => f.listing_id));
  }
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // สถิติ (ไม่ระบุตัวตน): การค้นหาที่มีเงื่อนไข + จำนวนผลลัพธ์ (0 = ค้นแล้วไม่พบ) + การแสดงทรัพย์ในผลค้นหา
  const searched = Boolean(sp.mode || sp.type || sp.source || sp.province || sp.q || sp.min != null || sp.max != null || sp.beds != null);
  if (sp.page <= 1) {
    const ua = (await headers()).get("user-agent"); // อ่านก่อนเข้า after() (ใน after อ่าน headers ไม่ได้)
    const uid = user?.id ?? null;
    const ids = items.map((i) => i.id);
    after(async () => {
      if (searched) await trackUsage({ kind: "search", key: sp.type ?? "any", key2: sp.mode ?? "any", key3: sp.province ?? "any", band: priceBand(sp.mode, sp.max ?? sp.min), n: total }, uid, ua);
      await trackImpressions(ids, uid, ua);
    });
  }
  const hasFilters = Boolean(sp.mode || sp.type || sp.source || sp.province || sp.q || sp.min != null || sp.max != null || sp.beds != null || sp.minMatch != null);
  const here = searchHref(sp);
  // ไม่พบรายการ: ลองตัดเงื่อนไขทีละอย่าง บอกผู้ใช้ตรง ๆ ว่าตัดอะไรแล้วจะพบกี่รายการ (ส่วนมากเกิดจากเงื่อนไขที่ซ่อนอยู่ เช่น ซื้อ/เช่า หรืองบ)
  const relax: { key: string; label: string; href: string; n: number }[] = [];
  if (total === 0 && hasFilters) {
    const tries: [string, string, Partial<Record<keyof typeof sp, null | string>>, boolean][] = [
      ["mode", t.s_relax_mode, { mode: null }, Boolean(sp.mode)], ["type", t.s_relax_type, { type: null }, Boolean(sp.type)], ["province", t.s_relax_province, { province: null }, Boolean(sp.province)],
      ["budget", t.s_relax_budget, { min: null, max: null }, sp.min != null || sp.max != null], ["beds", t.s_relax_beds, { beds: null }, sp.beds != null],
      ["q", t.s_relax_q, { q: "" }, Boolean(sp.q)], ["source", t.s_relax_source, { source: null }, Boolean(sp.source)], ["match", t.s_relax_match, { minMatch: null }, sp.minMatch != null],
    ];
    for (const [key, label, drop, on] of tries) {
      if (!on) continue;
      const next = { ...sp, ...drop } as typeof sp;
      const r = await searchListings({ ...next, page: 1 }, ui, user?.id ?? null);
      if (r.total > 0) relax.push({ key, label, href: searchHref(next), n: r.total });
    }
  }
  const pins = items.filter((i) => i.lat != null && i.lng != null).map((i) => ({ id: i.id, lat: i.lat!, lng: i.lng!, label: i.title, href: `/p/${i.slug}` }));
  const center = provinceByKey(sp.province) ?? undefined;

  const sel = "field mt-1 min-h-11";
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.s_title} />

      {aiOn && (user ? <NlSearch t={t} ui={ui} signedIn /> : <div className="mb-4"><AiLoginNote t={t} next="/search" tone="light" /></div>)}
      <form action="/search" className="card mb-6 p-4 md:p-5" data-testid="search-form">
        <div className="flex gap-2">
          <input name="q" defaultValue={sp.q} placeholder={t.s_q} aria-label={t.s_q} className="field" data-testid="search-q" />
          <button className="btn btn-primary shrink-0" data-testid="search-submit">{t.searchButton}</button>
        </div>
        {/* มือถือ: พับ/กางตัวกรองด้วย checkbox (ไม่ต้องใช้ JavaScript); เดสก์ท็อป: แสดงเสมอ */}
        <input key={here} type="checkbox" id="filters-toggle" aria-label={t.s_filters} defaultChecked={hasFilters} className="peer sr-only" data-testid="filters-toggle" />
        <label htmlFor="filters-toggle" className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium text-primary md:hidden"><SlidersHorizontal aria-hidden className="size-4" />{t.s_filters}</label>
        <div className="hidden peer-checked:block md:block">
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-medium">{t.s_mode_all}
              <select name="mode" defaultValue={sp.mode ?? ""} className={sel} data-testid="f-mode"><option value="">{t.s_mode_all}</option><option value="buy">{t.s_mode_buy}</option><option value="rent">{t.s_mode_rent}</option><option value="invest">{t.s_mode_invest}</option></select>
            </label>
            <label className="text-sm font-medium">{t.s_type}
              <select name="type" defaultValue={sp.type ?? ""} className={sel} data-testid="f-type"><option value="">{t.s_any}</option>{PROPERTY_TYPES.map((x) => <option key={x} value={x}>{lbl(t, "type_", x)}</option>)}</select>
            </label>
            <label className="text-sm font-medium">{t.s_source}
              <select name="source" defaultValue={sp.source ?? ""} className={sel} data-testid="f-source"><option value="">{t.s_any}</option>{SOURCE_TYPES.map((x) => <option key={x} value={x}>{lbl(t, "source_", x)}</option>)}</select>
            </label>
            <label className="text-sm font-medium">{t.s_province}
              <select name="province" defaultValue={sp.province ?? ""} className={sel} data-testid="f-province"><option value="">{t.s_any}</option>{PROVINCES.map((x) => <option key={x.key} value={x.key}>{x[lang]}</option>)}</select>
            </label>
            <label className="text-sm font-medium">{t.s_min_price}<input name="min" inputMode="numeric" defaultValue={sp.min ?? ""} className={sel} data-testid="f-min" /></label>
            <label className="text-sm font-medium">{t.s_max_price}<input name="max" inputMode="numeric" defaultValue={sp.max ?? ""} className={sel} data-testid="f-max" /></label>
            <label className="text-sm font-medium">{t.s_beds}<input name="beds" inputMode="numeric" defaultValue={sp.beds ?? ""} className={sel} data-testid="f-beds" /></label>
            {matchOn && <label className="text-sm font-medium">{t.min_match}<input name="minmatch" inputMode="numeric" defaultValue={sp.minMatch ?? ""} className={sel} data-testid="f-minmatch" /></label>}
            <label className="text-sm font-medium">{t.s_sort}
              <select name="sort" defaultValue={sp.sort} className={sel} data-testid="f-sort"><option value="new">{t.s_sort_new}</option><option value="price_asc">{t.s_sort_price_asc}</option><option value="price_desc">{t.s_sort_price_desc}</option>{matchOn && <option value="match">{t.sort_match}</option>}</select>
            </label>
          </div>
          <input type="hidden" name="view" value={sp.view} />
          <div className="mt-3 flex gap-3">
            <button className="btn btn-primary min-h-10 px-5 text-sm">{t.s_apply}</button>
            {hasFilters && <Link href="/search" className="btn btn-ghost min-h-10 px-5 text-sm" data-testid="reset-filters">{t.s_reset}</Link>}
          </div>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" data-testid="result-count"><b className="text-ink">{total.toLocaleString()}</b> {t.s_results}</p>
        <div className="flex gap-1 rounded-full bg-surface-2 p-1" role="group">
          <Link href={searchHref(sp, { view: "list", page: 1 })} aria-current={sp.view === "list"} data-testid="view-list" className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${sp.view === "list" ? "bg-primary text-on-primary" : ""}`}><LayoutGrid aria-hidden className="size-4" />{t.s_view_list}</Link>
          <Link href={searchHref(sp, { view: "map", page: 1 })} aria-current={sp.view === "map"} data-testid="view-map" className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${sp.view === "map" ? "bg-primary text-on-primary" : ""}`}><MapIcon aria-hidden className="size-4" />{t.s_view_map}</Link>
        </div>
      </div>

      {sp.view === "map" && (
        <div className="mb-6">
          <MapViewLazy pins={pins} center={center} className="h-[420px] w-full overflow-hidden rounded-2xl md:h-[520px]" label={t.s_view_map} />
          <p className="mt-2 text-xs text-muted">{t.s_map_note}</p>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card p-8 text-center text-muted" data-testid="no-results">
          <p>{hasFilters ? t.s_no_results : t.s_empty_db}</p>
          {relax.length > 0 && (
            <div className="mt-4 text-sm" data-testid="relax">
              <p className="font-medium text-ink">{t.s_relax_title}</p>
              <ul className="mt-3 flex flex-wrap justify-center gap-2">
                {relax.map((r) => <li key={r.key}><Link href={r.href} className="btn btn-outline min-h-11 px-4 text-sm" data-testid="relax-opt" data-drop={r.key}>{t.s_relax_drop} {r.label} · {r.n} {t.s_items}</Link></li>)}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="results">
          {items.map((c) => <ListingCard key={c.id} c={c} t={t} lang={lang} mode={sp.mode} signedIn={Boolean(user)} favorite={favs.has(c.id)} returnTo={here} />)}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="pagination" data-testid="pagination">
          {sp.page > 1 ? <Link href={searchHref(sp, { page: sp.page - 1 })} className="btn btn-ghost min-h-10 px-4 text-sm" rel="prev"><ChevronLeft aria-hidden className="size-4" />{t.s_prev}</Link> : <span />}
          <span className="text-sm text-muted">{t.s_page} {sp.page} / {pages}</span>
          {sp.page < pages ? <Link href={searchHref(sp, { page: sp.page + 1 })} className="btn btn-ghost min-h-10 px-4 text-sm" rel="next">{t.s_next_page}<ChevronRight aria-hidden className="size-4" /></Link> : <span />}
        </nav>
      )}
    </div>
  );
}
