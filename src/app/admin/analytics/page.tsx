import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildFunnel, parseAnalytics, retentionRate, SUPPLY_FUNNEL, DEMAND_FUNNEL, REVENUE_FUNNEL, type FunnelStep } from "@/lib/analytics/events";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AnalyticsTabs } from "@/components/admin/UsageUi";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminAnalytics };
}

function Funnel({ title, steps, label }: { title: string; steps: FunnelStep[]; label: (e: string) => string }) {
  const max = Math.max(1, ...steps.map((s) => s.users));
  return (
    <section className="card p-5" aria-label={title} data-testid="funnel">
      <h2 className="font-semibold">{title}</h2>
      <ol className="mt-3 space-y-2">
        {steps.map((s) => (
          <li key={s.event} data-event={s.event} data-users={s.users}>
            <div className="flex justify-between text-sm"><span>{label(s.event)}</span><span className="tabular-nums">{s.users}{s.pctOfPrev !== null && <span className="ml-2 text-xs text-muted">{s.pctOfPrev}%</span>}</span></div>
            <div className="mt-1 h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full bg-primary" style={{ width: `${(s.users / max) * 100}%` }} /></div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t }, sp] = await Promise.all([getT(), searchParams]);
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const r = await supabaseAdmin().rpc("admin_analytics", { p_days: days });
  const a = parseAnalytics(r.error ? null : r.data);
  const byEvent = Object.fromEntries(a.events.map((e) => [e.event, e.users]));
  const label = (e: string) => (t as Record<string, string>)[`ev_${e}`] ?? e;
  const maxDaily = Math.max(1, ...a.daily.map((d) => d.n));
  const d1 = retentionRate(a.retention.d1_eligible, a.retention.d1);
  const d7 = retentionRate(a.retention.d7_eligible, a.retention.d7);
  return (
    <>
      <BackLink pathname="/admin/analytics" t={t} />
      <PageHeader title={t.an_title} desc={t.an_desc} />
      <AnalyticsTabs t={t} active="overview" />
      <nav className="mb-4 flex gap-2" aria-label={t.an_range}>
        {[7, 30, 90].map((d) => <Link key={d} href={`/admin/analytics?days=${d}`} aria-current={d === days ? "page" : undefined} className={`btn min-h-11 ${d === days ? "btn-primary" : "btn-outline"}`}>{d} {t.an_days}</Link>)}
      </nav>
      <div className="grid grid-cols-3 gap-3" data-testid="an-cards">
        {[["DAU", a.dau], ["WAU", a.wau], ["MAU", a.mau]].map(([k, v]) => <div key={k as string} className="card p-4 text-center"><p className="text-xs text-muted">{k}</p><p className="text-2xl font-semibold tabular-nums" data-testid={`an-${String(k).toLowerCase()}`}>{v}</p></div>)}
      </div>
      <section className="card mt-4 p-5" aria-label={t.an_daily}>
        <h2 className="font-semibold">{t.an_daily}</h2>
        <div className="mt-3 flex h-28 items-end gap-px" role="img" aria-label={t.an_daily} data-testid="an-daily">
          {a.daily.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`} className="min-w-px flex-1 rounded-t bg-primary/80" style={{ height: `${Math.max(2, (d.n / maxDaily) * 100)}%` }} />)}
        </div>
      </section>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Funnel title={t.an_f_supply} steps={buildFunnel(SUPPLY_FUNNEL, byEvent)} label={label} />
        <Funnel title={t.an_f_demand} steps={buildFunnel(DEMAND_FUNNEL, byEvent)} label={label} />
        <Funnel title={t.an_f_revenue} steps={buildFunnel(REVENUE_FUNNEL, byEvent)} label={label} />
      </div>
      <p className="mt-2 text-xs text-muted">{t.an_funnel_note}</p>
      <section className="card mt-4 p-5" data-testid="an-retention">
        <h2 className="font-semibold">{t.an_retention}</h2>
        <p className="mt-2 text-sm">{t.an_cohort}: {a.retention.cohort} · D1: {d1 === null ? "—" : `${d1}%`} · D7: {d7 === null ? "—" : `${d7}%`}</p>
      </section>
      <section className="card mt-4 overflow-x-auto p-0" tabIndex={0} role="region" aria-label={t.an_event}>
        <table className="w-full min-w-[420px] text-left text-sm" data-testid="an-events">
          <thead className="bg-surface-2 text-xs text-muted"><tr><th className="p-3">{t.an_event}</th><th className="p-3 text-right">{t.an_times}</th><th className="p-3 text-right">{t.an_users}</th></tr></thead>
          <tbody>{a.events.length === 0 && <tr><td colSpan={3} className="p-4 text-muted">{t.aud_empty}</td></tr>}{a.events.map((e) => <tr key={e.event} className="border-t border-line" data-event={e.event}><td className="p-3">{label(e.event)}</td><td className="p-3 text-right tabular-nums">{e.n}</td><td className="p-3 text-right tabular-nums">{e.users}</td></tr>)}</tbody>
        </table>
      </section>
    </>
  );
}
