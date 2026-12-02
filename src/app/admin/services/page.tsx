import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { ORDER_STATUSES } from "@/lib/services/rules";
import { loadTypes, typeName } from "@/lib/services/server";
import { AdminServicesTabs } from "@/components/services/AdminTabs";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminServices };
}

export default async function AdminServicesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ t, ui }, sp] = await Promise.all([getT(), searchParams]);
  const admin = supabaseAdmin();
  const filter = sp.status && (ORDER_STATUSES as readonly string[]).includes(sp.status) ? sp.status : sp.status === "attention" ? "attention" : "open";
  const [all, types, apps, creds] = await Promise.all([
    admin.from("service_orders").select("id, title, service_code, status, progress, needs_coordinator, updated_at, provider_id, customer_id, total_thb").order("updated_at", { ascending: false }).limit(300),
    loadTypes(),
    admin.from("service_providers").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("provider_credentials").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  if (all.error) return <LoadError t={t} href="/admin/services" />;
  const orders = all.data ?? [];
  const counts: Record<string, number> = {};
  for (const o of orders) counts[o.status] = (counts[o.status] ?? 0) + 1;
  const open = orders.filter((o) => !["closed", "cancelled"].includes(o.status));
  const attention = orders.filter((o) => o.needs_coordinator || o.status === "disputed" || o.status === "requested");
  const shown = filter === "open" ? open : filter === "attention" ? attention : orders.filter((o) => o.status === filter);
  const byCode = Object.fromEntries(types.map((x) => [x.code, x]));
  const max = Math.max(1, ...Object.values(counts));
  const chartStatuses = ["requested", "matched", "survey", "quoted", "awaiting_deposit", "scheduled", "in_progress", "ready_for_inspection", "rework", "accepted", "awaiting_retention", "warranty", "disputed"] as const;
  return (
    <>
      <BackLink pathname="/admin/services" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_desc} />
      <AdminServicesTabs t={t} active="orders" />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="adm-svc-kpis">
        <div className="card p-3"><p className="text-2xl font-bold" data-testid="adm-kpi-open">{open.length}</p><p className="text-xs text-muted">{t.s12_adm_kpi_open}</p></div>
        <div className="card p-3"><p className="text-2xl font-bold text-danger" data-testid="adm-kpi-attention">{attention.length}</p><p className="text-xs text-muted">{t.s12_adm_kpi_attention}</p></div>
        <div className="card p-3"><p className="text-2xl font-bold text-gold-ink">{apps.count ?? 0}</p><p className="text-xs text-muted">{t.s12_adm_kpi_apps}</p></div>
        <div className="card p-3"><p className="text-2xl font-bold text-gold-ink">{creds.count ?? 0}</p><p className="text-xs text-muted">{t.s12_adm_kpi_creds}</p></div>
      </div>
      <section className="card mb-5 p-4" aria-labelledby="board-h"><h2 id="board-h" className="font-semibold">{t.s12_adm_board}</h2>
        <ul className="mt-3 space-y-1.5" data-testid="adm-svc-board">
          {chartStatuses.map((s) => <li key={s}><Link href={`/admin/services?status=${s}`} className="flex items-center gap-2 text-sm hover:underline"><span className="w-40 shrink-0 truncate">{(t as Record<string, string>)[`s12_st_${s}`]}</span><span className="h-3 flex-1 rounded-full bg-surface-2"><span className={`block h-3 rounded-full ${s === "disputed" || s === "rework" ? "bg-danger" : s === "requested" ? "bg-gold" : "bg-primary"}`} style={{ width: `${((counts[s] ?? 0) / max) * 100}%` }} /></span><b className="w-8 text-right tabular-nums">{counts[s] ?? 0}</b></Link></li>)}
        </ul>
      </section>
      <nav className="mb-3 flex flex-wrap gap-2" aria-label={t.s12_adm_filter}>
        {["open", "attention"].map((f) => <Link key={f} href={`/admin/services?status=${f}`} aria-current={filter === f ? "page" : undefined} className={`btn min-h-9 text-xs ${filter === f ? "btn-primary" : "btn-outline"}`}>{(t as Record<string, string>)[`s12_adm_f_${f}`]}</Link>)}
      </nav>
      <ul className="space-y-2" data-testid="adm-svc-list">
        {shown.length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {shown.map((o) => (
          <li key={o.id}><Link href={`/admin/services/${o.id}`} className="card flex flex-wrap items-center gap-3 p-3 hover:border-primary" data-testid="adm-svc-row" data-status={o.status} data-id={o.id}>
            <span className="min-w-0 flex-1"><span className="block text-xs text-muted">{byCode[o.service_code] ? typeName(byCode[o.service_code], ui) : o.service_code}</span><span className="block truncate font-medium">{o.title}</span></span>
            {o.needs_coordinator && <span className="rounded-full border border-danger bg-surface px-2 py-0.5 text-xs text-danger">{t.s12_needs_coordinator}</span>}
            <span className="rounded-full bg-gold-light/60 px-2 py-0.5 text-xs font-semibold text-navy">{(t as Record<string, string>)[`s12_st_${o.status}`]}</span>
            <span className="w-10 text-right text-xs tabular-nums">{o.progress}%</span>
          </Link></li>
        ))}
      </ul>
    </>
  );
}
