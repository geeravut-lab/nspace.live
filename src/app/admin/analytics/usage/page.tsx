import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { NAV } from "@/config/nav";
import { lbl } from "@/lib/listings/labels";
import { provinceName } from "@/lib/geo/provinces";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AnalyticsTabs, DataTable, RangeNav, SectionHead } from "@/components/admin/UsageUi";
import { listingRank, offerInterest, parseDays, parseDir, typeInterest, usageRank } from "@/lib/usage/report";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.u11_usage_title };
}

export default async function UsagePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t, lang }, sp] = await Promise.all([getT(), searchParams]);
  const days = parseDays(sp.days);
  const dirs = { a: parseDir(sp.a), b: parseDir(sp.b), c: parseDir(sp.c), d: parseDir(sp.d), e: parseDir(sp.e) };
  const [navRows, listings, types, offers, tools] = await Promise.all([
    usageRank("nav", days, dirs.a), listingRank(days, dirs.b), typeInterest(days, dirs.c), offerInterest(days, dirs.d), usageRank("tool", days, dirs.e),
  ]);
  const base = "/admin/analytics/usage";
  const keep = (omit: string) => Object.fromEntries(Object.entries({ days: String(days), a: dirs.a, b: dirs.b, c: dirs.c, d: dirs.d, e: dirs.e }).filter(([k]) => k !== omit));
  const exp = (table: string, dir: string) => `/admin/analytics/export?table=${table}&days=${days}&dir=${dir}`;
  const navLabel = (k: string) => { const i = NAV.find((x) => x.key === k); return i ? (t as Record<string, string>)[i.label] ?? k : k; };
  const toolLabel = (k: string) => (t as Record<string, string>)[`u11_tool_${k}`] ?? k;
  const pname = (p: string | null) => (p ? provinceName(p, lang) : "—");
  return (
    <>
      <BackLink pathname="/admin/analytics/usage" t={t} />
      <PageHeader title={t.u11_usage_title} desc={t.u11_usage_desc} />
      <AnalyticsTabs t={t} active="usage" />
      <RangeNav t={t} base={base} days={days} params={{ a: dirs.a, b: dirs.b, c: dirs.c, d: dirs.d, e: dirs.e }} />
      <p className="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary" data-testid="us-privacy">{t.u11_privacy_note}</p>

      <div className="space-y-5">
        <section className="card p-5" data-testid="sec-a">
          <SectionHead t={t} title={t.u11_a_title} base={base} param="a" dir={dirs.a} params={keep("a")} exportHref={exp("a", dirs.a)} testId="sec-a" />
          <DataTable testId="tbl-a" empty={t.u11_empty} head={[{ label: t.u11_menu }, { label: t.u11_hits, right: true }, { label: t.u11_users, right: true }, { label: t.u11_guests, right: true }]}
            rows={navRows.map((r) => [<span key="k" data-key={r.key}>{navLabel(r.key)}</span>, r.hits, r.users, r.guests])} />
        </section>

        <section className="card p-5" data-testid="sec-b">
          <SectionHead t={t} title={t.u11_b_title} note={t.u11_b_note} base={base} param="b" dir={dirs.b} params={keep("b")} exportHref={exp("b", dirs.b)} testId="sec-b" />
          <DataTable testId="tbl-b" minWidth={900} empty={t.u11_empty}
            head={[{ label: t.u11_listing }, { label: t.u11_type }, { label: t.u11_province }, { label: t.u11_views, right: true }, { label: t.u11_impr, right: true }, { label: t.u11_ctr, right: true }, { label: t.u11_saves, right: true }, { label: t.u11_saves7, right: true }, { label: t.u11_chats, right: true }, { label: t.u11_viewings, right: true }, { label: t.u11_offers, right: true }]}
            rows={listings.map((r) => [<Link key="l" href={`/p/${r.slug}`} className="font-medium text-primary underline" data-slug={r.slug}>{r.title}</Link>, lbl(t, "type_", r.type), pname(r.province), r.views, r.impressions, r.ctr == null || r.ctr > 100 ? "—" : `${r.ctr}%`, r.saves, r.saves7, r.chats, r.viewings, r.offers])} />
        </section>

        <section className="card p-5" data-testid="sec-c">
          <SectionHead t={t} title={t.u11_c_title} note={t.u11_c_note} base={base} param="c" dir={dirs.c} params={keep("c")} exportHref={exp("c", dirs.c)} testId="sec-c" />
          <DataTable testId="tbl-c" minWidth={820} empty={t.u11_empty}
            head={[{ label: t.u11_type }, { label: t.u11_score, right: true }, { label: t.u11_supply, right: true }, { label: t.u11_views, right: true }, { label: t.u11_saves, right: true }, { label: t.u11_chats, right: true }, { label: t.u11_viewings, right: true }, { label: t.u11_offers, right: true }, { label: t.u11_searches, right: true }]}
            rows={types.map((r) => [<span key="k" data-key={r.type}>{lbl(t, "type_", r.type)}</span>, <b key="s">{r.score}</b>, r.supply, r.views, r.saves, r.chats, r.viewings, r.offers, r.searches])} />
        </section>

        <section className="card p-5" data-testid="sec-d">
          <SectionHead t={t} title={t.u11_d_title} note={t.u11_d_note} base={base} param="d" dir={dirs.d} params={keep("d")} exportHref={exp("d", dirs.d)} testId="sec-d" />
          <DataTable testId="tbl-d" minWidth={760} empty={t.u11_empty}
            head={[{ label: t.u11_offer }, { label: t.u11_score, right: true }, { label: t.u11_supply, right: true }, { label: t.u11_views, right: true }, { label: t.u11_saves, right: true }, { label: t.u11_chats, right: true }, { label: t.u11_viewings, right: true }, { label: t.u11_offers, right: true }]}
            rows={offers.map((r) => [<span key="k" data-key={r.offer}>{lbl(t, "offer_", r.offer).split(" (")[0]}</span>, <b key="s">{r.score}</b>, r.supply, r.views, r.saves, r.chats, r.viewings, r.offers])} />
        </section>

        <section className="card p-5" data-testid="sec-e">
          <SectionHead t={t} title={t.u11_e_title} note={t.u11_e_note} base={base} param="e" dir={dirs.e} params={keep("e")} exportHref={exp("e", dirs.e)} testId="sec-e" />
          <DataTable testId="tbl-e" empty={t.u11_empty} head={[{ label: t.u11_tool }, { label: t.u11_hits, right: true }, { label: t.u11_users, right: true }, { label: t.u11_guests, right: true }]}
            rows={tools.map((r) => [<span key="k" data-key={r.key}>{toolLabel(r.key)}</span>, r.hits, r.users, r.guests])} />
        </section>
      </div>
    </>
  );
}
