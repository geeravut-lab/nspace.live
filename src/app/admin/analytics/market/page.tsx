import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { lbl } from "@/lib/listings/labels";
import { provinceName } from "@/lib/geo/provinces";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AnalyticsTabs, DataTable, RangeNav, SectionHead } from "@/components/admin/UsageUi";
import { funnelBy, listingRank, parseDays, parseDir, qualityEffect, responseStats, searchGap } from "@/lib/usage/report";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.u11_market_title };
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : "—");

export default async function MarketPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t, lang }, sp] = await Promise.all([getT(), searchParams]);
  const days = parseDays(sp.days);
  const dirs = { f1: parseDir(sp.f1), f2: parseDir(sp.f2), f4t: parseDir(sp.f4t), f4p: parseDir(sp.f4p) };
  const [gap, listings, byType, byProv, resp, quality] = await Promise.all([
    searchGap(days, dirs.f1), listingRank(days, dirs.f2, 30), funnelBy(days, "type", dirs.f4t), funnelBy(days, "province", dirs.f4p), responseStats(days), qualityEffect(days),
  ]);
  const base = "/admin/analytics/market";
  const keep = (omit: string) => Object.fromEntries(Object.entries({ days: String(days), f1: dirs.f1, f2: dirs.f2, f4t: dirs.f4t, f4p: dirs.f4p }).filter(([k]) => k !== omit));
  const exp = (table: string, dir: string) => `/admin/analytics/export?table=${table}&days=${days}&dir=${dir}`;
  const tt = t as Record<string, string>;
  const pname = (p: string) => (p === "any" || p === "unknown" ? tt.u11_any : provinceName(p, lang));
  const funnelHead = (first: string) => [{ label: first }, { label: t.u11_views, right: true }, { label: t.u11_saves, right: true }, { label: t.u11_chats, right: true }, { label: t.u11_viewings, right: true }, { label: t.u11_offers, right: true }, { label: t.u11_closed, right: true }];
  const funnelRows = (rows: typeof byType, label: (d: string) => string) => rows.map((r) => [<span key="k" data-key={r.dim}>{label(r.dim)}</span>, r.views, <>{r.saves} <span className="text-xs text-muted">({pct(r.saves, r.views)})</span></>, <>{r.chats} <span className="text-xs text-muted">({pct(r.chats, r.views)})</span></>, r.viewings, r.offers, r.closed]);
  const stat = (label: string, value: string | number | null, id: string) => <div className="rounded-2xl bg-surface-2 p-3" data-testid={id}><p className="text-xs text-muted">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value ?? "—"}</p></div>;
  return (
    <>
      <BackLink pathname="/admin/analytics/market" t={t} />
      <PageHeader title={t.u11_market_title} desc={t.u11_market_desc} />
      <AnalyticsTabs t={t} active="market" />
      <RangeNav t={t} base={base} days={days} params={{ f1: dirs.f1, f2: dirs.f2, f4t: dirs.f4t, f4p: dirs.f4p }} />

      <div className="space-y-5">
        <section className="card p-5" data-testid="sec-f1">
          <SectionHead t={t} title={t.u11_f1_title} note={t.u11_f1_note} base={base} param="f1" dir={dirs.f1} params={keep("f1")} exportHref={exp("f1", dirs.f1)} testId="sec-f1" />
          <DataTable testId="tbl-f1" minWidth={800} empty={t.u11_empty}
            head={[{ label: t.u11_type }, { label: t.u11_mode }, { label: t.u11_province }, { label: t.u11_band }, { label: t.u11_searches, right: true }, { label: t.u11_zero, right: true }, { label: t.u11_supply, right: true }, { label: t.u11_per_listing, right: true }]}
            rows={gap.map((r) => [r.type === "any" ? tt.u11_any : lbl(t, "type_", r.type), tt[`u11_mode_${r.mode}`] ?? r.mode, pname(r.province), tt[`u11_band_${r.band}`] ?? r.band, r.searches, r.zero, r.supply, r.perListing])} />
        </section>

        <section className="card p-5" data-testid="sec-f2">
          <SectionHead t={t} title={t.u11_f2_title} note={t.u11_b_note} base={base} param="f2" dir={dirs.f2} params={keep("f2")} exportHref={exp("b", dirs.f2)} testId="sec-f2" />
          <DataTable testId="tbl-f2" minWidth={760} empty={t.u11_empty}
            head={[{ label: t.u11_listing }, { label: t.u11_impr, right: true }, { label: t.u11_views, right: true }, { label: t.u11_ctr, right: true }, { label: t.u11_saves, right: true }, { label: t.u11_saves7, right: true }, { label: t.u11_chats, right: true }]}
            rows={listings.map((r) => [<Link key="l" href={`/p/${r.slug}`} className="font-medium text-primary underline">{r.title}</Link>, r.impressions, r.views, r.ctr == null || r.ctr > 100 ? "—" : `${r.ctr}%`, r.saves, r.saves7, r.chats])} />
        </section>

        <section className="card p-5" data-testid="sec-f4">
          <h2 className="font-semibold">{t.u11_f4_title}</h2>
          <div className="mt-4">
            <SectionHead t={t} title={t.u11_f4_by_type} base={base} param="f4t" dir={dirs.f4t} params={keep("f4t")} exportHref={exp("f4t", dirs.f4t)} testId="sec-f4t" />
            <DataTable testId="tbl-f4t" minWidth={640} empty={t.u11_empty} head={funnelHead(t.u11_type)} rows={funnelRows(byType, (d) => lbl(t, "type_", d))} />
          </div>
          <div className="mt-6">
            <SectionHead t={t} title={t.u11_f4_by_province} base={base} param="f4p" dir={dirs.f4p} params={keep("f4p")} exportHref={exp("f4p", dirs.f4p)} testId="sec-f4p" />
            <DataTable testId="tbl-f4p" minWidth={640} empty={t.u11_empty} head={funnelHead(t.u11_province)} rows={funnelRows(byProv, pname)} />
          </div>
        </section>

        <section className="card p-5" data-testid="sec-f5">
          <h2 className="font-semibold">{t.u11_f5_title}</h2>
          <p className="mt-1 text-xs text-muted">{t.u11_f5_note}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            {stat(t.u11_f5_chats, resp.chats, "f5-chats")}
            {stat(t.u11_f5_reply_rate, resp.replyRate == null ? null : `${resp.replyRate}%`, "f5-reply")}
            {stat(t.u11_f5_median, resp.medianMin, "f5-median")}
            {stat(t.u11_f5_1h, resp.within1h, "f5-1h")}
            {stat(t.u11_f5_24h, resp.within24h, "f5-24h")}
            {stat(t.u11_f5_published, resp.published, "f5-published")}
            {stat(t.u11_f5_with_lead, resp.withLead, "f5-with-lead")}
            {stat(t.u11_f5_lead7, resp.lead7, "f5-lead7")}
            {stat(t.u11_f5_days_lead, resp.daysToLead, "f5-days-lead")}
            {stat(t.u11_closed, resp.closed, "f5-closed")}
            {stat(t.u11_f5_days_close, resp.daysToClose, "f5-days-close")}
          </div>
        </section>

        <section className="card p-5" data-testid="sec-f6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="font-semibold">{t.u11_f6_title}</h2><p className="mt-1 text-xs text-muted">{t.u11_f6_note}</p></div>
            <a href={exp("f6", "desc")} className="btn btn-outline min-h-9 px-3 text-xs" data-nobusy="true" data-testid="sec-f6-csv">{t.u11_csv}</a>
          </div>
          <DataTable testId="tbl-f6" minWidth={640} empty={t.u11_empty}
            head={[{ label: t.u11_dim }, { label: t.u11_bucket }, { label: t.u11_listings_n, right: true }, { label: t.u11_avg_views, right: true }, { label: t.u11_leads, right: true }, { label: t.u11_lead_rate, right: true }]}
            rows={quality.map((r) => [tt[`u11_dim_${r.dimension}`] ?? r.dimension, tt[`u11_b_${r.bucket}`] ?? r.bucket, r.listings, r.avgViews, r.leads, r.leadRate ?? "—"])} />
        </section>
      </div>
    </>
  );
}
