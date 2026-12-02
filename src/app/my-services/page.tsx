import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { LoadError } from "@/components/LoadError";
import { isFinal } from "@/lib/services/rules";
import { loadTypes, typeName } from "@/lib/services/server";
import { Ring } from "@/components/services/OrderView";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_my_title, robots: { index: false } };
}

export default async function MyServicesPage() {
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/my-services");
  const admin = supabaseAdmin();
  const [ordersRes, types, dueRes] = await Promise.all([
    admin.from("service_orders").select("id, title, service_code, status, progress, total_thb, updated_at, start_date, end_date, needs_coordinator").eq("customer_id", user.id).order("updated_at", { ascending: false }).limit(100),
    loadTypes(),
    admin.from("service_milestones").select("order_id, amount_thb, status, service_orders!inner(customer_id)").eq("status", "due").eq("service_orders.customer_id", user.id),
  ]);
  if (ordersRes.error) return <LoadError t={t} href="/my-services" />;
  const orders = ordersRes.data ?? [];
  const byCode = Object.fromEntries(types.map((x) => [x.code, x]));
  const dueBy = new Map<string, number>();
  for (const m of dueRes.data ?? []) dueBy.set(m.order_id as string, (dueBy.get(m.order_id as string) ?? 0) + Number(m.amount_thb));
  const waiting = orders.filter((o) => ["quoted", "ready_for_inspection", "awaiting_deposit", "awaiting_retention"].includes(o.status) || dueBy.has(o.id)).length;
  const active = orders.filter((o) => !isFinal(o.status) && !["warranty"].includes(o.status)).length;
  const done = orders.filter((o) => ["warranty", "closed"].includes(o.status)).length;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10" data-testid="my-services">
      <PageHeader title={t.s12_my_title} desc={t.s12_my_desc} />
      <div className="mb-5 grid grid-cols-3 gap-3" data-testid="svc-kpis">
        <div className="card p-3 text-center"><p className="text-2xl font-bold" data-testid="kpi-active">{active}</p><p className="text-xs text-muted">{t.s12_kpi_active}</p></div>
        <div className="card p-3 text-center"><p className="text-2xl font-bold text-gold-ink" data-testid="kpi-waiting">{waiting}</p><p className="text-xs text-muted">{t.s12_kpi_waiting}</p></div>
        <div className="card p-3 text-center"><p className="text-2xl font-bold text-primary" data-testid="kpi-done">{done}</p><p className="text-xs text-muted">{t.s12_kpi_done}</p></div>
      </div>
      <p className="mb-4"><Link href="/services" className="btn btn-primary min-h-11" data-testid="my-services-new">{t.s12_choose_service}</Link></p>
      <ul className="space-y-3" data-testid="my-services-list">
        {orders.length === 0 && <li className="card p-5 text-muted" data-testid="my-services-empty">{t.s12_my_empty}</li>}
        {orders.map((o) => (
          <li key={o.id}>
            <Link href={`/my-services/${o.id}`} className="card flex items-center gap-4 p-4 transition hover:border-primary" data-testid="my-service-row" data-status={o.status} data-id={o.id}>
              {["in_progress", "rework", "ready_for_inspection", "warranty", "closed"].includes(o.status) ? <Ring pct={o.progress} size={64} label={t.s12_progress} /> : <span className="grid size-16 shrink-0 place-items-center rounded-full bg-surface-2 text-2xl" aria-hidden>🛠</span>}
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted">{byCode[o.service_code] ? typeName(byCode[o.service_code], ui) : o.service_code}</span>
                <span className="block truncate font-semibold">{o.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-gold-light/60 px-2 py-0.5 font-semibold text-navy">{(t as Record<string, string>)[`s12_st_${o.status}`]}</span>{dueBy.has(o.id) && <span className="rounded-full bg-gold px-2 py-0.5 font-semibold text-navy-deep">{t.s12_pay_due}: ฿{(dueBy.get(o.id) ?? 0).toLocaleString(lang === "th" ? "th-TH" : "en-US")}</span>}{o.needs_coordinator && <span className="rounded-full border border-danger bg-surface px-2 py-0.5 text-danger">{t.s12_needs_coordinator}</span>}</span>
              </span>
              {o.total_thb && <span className="hidden text-right text-sm tabular-nums sm:block">฿{Number(o.total_thb).toLocaleString(lang === "th" ? "th-TH" : "en-US")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
