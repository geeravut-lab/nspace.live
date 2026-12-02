import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { buildBusinessReport, type ROrder } from "@/lib/services/report";
import { loadTypes, typeName } from "@/lib/services/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_adm_tab_reports };
}
const baht = (n: number, lang: string) => `฿${Number(n).toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 0 })}`;
const pct = (v: number | null) => (v == null ? "—" : `${v}%`);
const RANGES = [30, 90, 365] as const;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
function Kpi({ k, v, sub, id }: { k: string; v: string; sub?: string; id: string }) {
  return <div className="card p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-2xl font-semibold tabular-nums" data-testid={id}>{v}</p>{sub && <p className="mt-1 text-xs text-muted">{sub}</p>}</div>;
}

export default async function AdminServiceReportsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const days = (RANGES as readonly number[]).includes(Number(sp.days)) ? Number(sp.days) : 90;
  const { t, lang, ui } = await getT();
  const admin = supabaseAdmin();
  const since = daysAgo(days);
  const { data: orders, error } = await admin.from("service_orders").select("id, service_code, provider_id, status, total_thb, fee_thb, created_at, matched_at, signed_at, started_at, ready_at, accepted_at, start_date, end_date").gte("created_at", since).limit(5000);
  if (error) return <LoadError t={t} href="/admin/services/reports" />;
  const ids = (orders ?? []).map((o) => o.id as string);
  const [types, { data: provs }, { data: ms }, { data: payouts }, { count: disputes }, logsRes] = await Promise.all([
    loadTypes(),
    admin.from("service_providers").select("id, name, rating_avg, rating_count").limit(500),
    admin.from("service_milestones").select("amount_thb").eq("status", "paid").gte("paid_at", since).limit(20000),
    admin.from("service_payouts").select("status, gross_thb, fee_thb, net_thb, provider_id").limit(5000),
    admin.from("service_disputes").select("id", { count: "exact", head: true }).gte("created_at", since),
    ids.length ? admin.from("service_logs").select("order_id, log_date").in("order_id", ids.slice(0, 1000)).limit(20000) : Promise.resolve({ data: [] }),
  ]);
  const r = buildBusinessReport({
    orders: (orders ?? []) as unknown as ROrder[], paidMilestones: (ms ?? []).map((m) => ({ amount_thb: Number(m.amount_thb) })), logs: (logsRes.data ?? []) as { order_id: string; log_date: string }[],
    flows: Object.fromEntries(types.map((x) => [x.code, x.flow])), payouts: (payouts ?? []).map((p) => ({ ...p, gross_thb: Number(p.gross_thb), fee_thb: Number(p.fee_thb), net_thb: Number(p.net_thb) })) as never,
    disputes: disputes ?? 0, providers: (provs ?? []).map((p) => ({ id: p.id as string, name: p.name as string, rating_avg: Number(p.rating_avg), rating_count: Number(p.rating_count) })),
  });
  const nameOf = new Map(types.map((x) => [x.code, typeName(x, ui)]));
  const steps = [["requested", r.funnel.requested], ["matched", r.funnel.matched], ["signed", r.funnel.signed], ["started", r.funnel.started], ["accepted", r.funnel.accepted]] as const;
  const top = Math.max(1, r.funnel.requested);
  return (
    <>
      <BackLink pathname="/admin/services/reports" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_reports_desc} />
      <AdminServicesTabs t={t} active="reports" />
      <nav className="mb-5 flex flex-wrap gap-2" aria-label={t.s12_rp_range}>{RANGES.map((d) => <Link key={d} href={`/admin/services/reports?days=${d}`} aria-current={d === days ? "page" : undefined} className={`btn min-h-10 text-sm ${d === days ? "btn-primary" : "btn-outline"}`}>{d} {t.s12_days}</Link>)}</nav>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="rp-kpis">
        <Kpi id="rp-gmv" k={t.s12_rp_gmv} v={baht(r.gmv, lang)} sub={t.s12_rp_gmv_sub} />
        <Kpi id="rp-collected" k={t.s12_rp_collected} v={baht(r.collected, lang)} />
        <Kpi id="rp-fees" k={t.s12_rp_fees} v={baht(r.fees, lang)} sub={t.s12_rp_fees_sub} />
        <Kpi id="rp-payout-pending" k={t.s12_rp_payout_pending} v={baht(r.payouts.pendingNet, lang)} sub={`${r.payouts.pendingN} ${t.s12_po_items}`} />
        <Kpi id="rp-days-match" k={t.s12_rp_days_match} v={r.daysToMatch == null ? "—" : `${r.daysToMatch} ${t.s12_days}`} />
        <Kpi id="rp-days-accept" k={t.s12_rp_days_accept} v={r.daysToAccept == null ? "—" : `${r.daysToAccept} ${t.s12_days}`} />
        <Kpi id="rp-ontime" k={t.s12_rp_ontime} v={pct(r.onTimeRate)} sub={`n=${r.onTimeN}`} />
        <Kpi id="rp-lograte" k={t.s12_rp_lograte} v={pct(r.logRate)} sub={t.s12_rp_lograte_sub} />
        <Kpi id="rp-disputes" k={t.s12_rp_disputes} v={`${r.disputes}`} sub={r.disputeRate == null ? undefined : `${r.disputeRate}% ${t.s12_rp_of_signed}`} />
      </div>

      <section className="card mt-6 p-4" aria-labelledby="rp-funnel-h" data-testid="rp-funnel">
        <h2 id="rp-funnel-h" className="font-display text-xl font-semibold">{t.s12_rp_funnel}</h2>
        <ul className="mt-3 space-y-2">
          {steps.map(([k, n]) => (
            <li key={k} data-step={k} data-n={n}><div className="flex justify-between text-sm"><span>{(t as Record<string, string>)[`s12_rp_f_${k}`]}</span><b className="tabular-nums">{n}</b></div><div className="mt-1 h-2.5 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((n / top) * 100)}%` }} /></div></li>
          ))}
        </ul>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-4" data-testid="rp-by-type">
          <h2 className="font-display text-xl font-semibold">{t.s12_rp_by_type}</h2>
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t.s12_rp_by_type}>
            <table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-1.5 pr-2 font-medium">{t.s12_rp_service}</th><th className="py-1.5 pr-2 text-right font-medium">{t.s12_rp_orders}</th><th className="py-1.5 pr-2 text-right font-medium">GMV</th><th className="py-1.5 text-right font-medium">{t.s12_rp_fees}</th></tr></thead>
              <tbody>{r.byType.length === 0 ? <tr><td colSpan={4} className="py-3 text-muted">{t.aud_empty}</td></tr> : r.byType.map((x) => <tr key={x.code} className="border-b border-line"><td className="py-1.5 pr-2">{nameOf.get(x.code) ?? x.code}</td><td className="py-1.5 pr-2 text-right tabular-nums">{x.orders}</td><td className="py-1.5 pr-2 text-right tabular-nums">{baht(x.gmv, lang)}</td><td className="py-1.5 text-right tabular-nums">{baht(x.fees, lang)}</td></tr>)}</tbody></table>
          </div>
        </section>
        <section className="card p-4" data-testid="rp-by-provider">
          <h2 className="font-display text-xl font-semibold">{t.s12_rp_by_provider}</h2>
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t.s12_rp_by_provider}>
            <table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-1.5 pr-2 font-medium">{t.s12_rp_provider}</th><th className="py-1.5 pr-2 text-right font-medium">{t.s12_rp_jobs}</th><th className="py-1.5 pr-2 text-right font-medium">{t.s12_rp_done}</th><th className="py-1.5 text-right font-medium">★</th></tr></thead>
              <tbody>{r.byProvider.length === 0 ? <tr><td colSpan={4} className="py-3 text-muted">{t.aud_empty}</td></tr> : r.byProvider.map((p) => <tr key={p.id} className="border-b border-line"><td className="py-1.5 pr-2">{p.name}</td><td className="py-1.5 pr-2 text-right tabular-nums">{p.jobs}</td><td className="py-1.5 pr-2 text-right tabular-nums">{p.accepted}</td><td className="py-1.5 text-right tabular-nums">{p.rating == null ? "—" : `${Number(p.rating).toFixed(1)} (${p.reviews})`}</td></tr>)}</tbody></table>
          </div>
        </section>
      </div>
      <p className="mt-4 text-xs text-muted">{t.s12_rp_note}</p>
    </>
  );
}
