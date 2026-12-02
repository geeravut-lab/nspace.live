import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { LoadError } from "@/components/LoadError";
import { loadTypes, myProvider, typeName } from "@/lib/services/server";
import { isFinal } from "@/lib/services/rules";
import { Ring } from "@/components/services/OrderView";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_prov_home_title, robots: { index: false } };
}


type JobItem = { id: string; title: string; service_code: string; status: string; progress: number };
type Dict_ = Awaited<ReturnType<typeof getT>>["t"];
function JobList({ t, ui, byCode, id, title, items }: { t: Dict_; ui: string; byCode: Record<string, Parameters<typeof typeName>[0]>; id: string; title: string; items: JobItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-6" aria-labelledby={id}>
      <h2 id={id} className="font-display text-xl font-semibold">{title}</h2>
      <ul className="mt-3 space-y-3">
        {items.map((o) => (
          <li key={o.id}><Link href={`/provider/${o.id}`} className="card flex items-center gap-4 p-4 transition hover:border-primary" data-testid="provider-job" data-status={o.status}>
            {["in_progress", "rework", "ready_for_inspection", "warranty", "closed"].includes(o.status) ? <Ring pct={o.progress} size={56} label={t.s12_progress} /> : <span className="grid size-14 shrink-0 place-items-center rounded-full bg-surface-2 text-xl" aria-hidden>🛠</span>}
            <span className="min-w-0 flex-1"><span className="block text-xs text-muted">{byCode[o.service_code] ? typeName(byCode[o.service_code], ui) : o.service_code}</span><span className="block truncate font-semibold">{o.title}</span><span className="mt-1 inline-block rounded-full bg-gold-light/60 px-2 py-0.5 text-xs font-semibold text-navy">{(t as Record<string, string>)[`s12_st_${o.status}`]}</span></span>
          </Link></li>
        ))}
      </ul>
    </section>
  );
}

export default async function ProviderHome() {
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/provider");
  const prov = await myProvider(user.id);
  if (!prov) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="provider-home" data-state="none">
        <PageHeader title={t.s12_prov_home_title} desc={t.s12_prov_intro} />
        <Link href="/provider/apply" className="btn btn-primary min-h-11" data-testid="provider-apply-link">{t.s12_prov_apply_cta}</Link>
      </div>
    );
  }
  if (prov.status !== "approved") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="provider-home" data-state={prov.status}>
        <PageHeader title={t.s12_prov_home_title} />
        <p className="card p-5" data-testid="provider-status">{(t as Record<string, string>)[`s12_provst_${prov.status}`]}{prov.review_note ? ` — ${prov.review_note}` : ""}</p>
        <p className="mt-4"><Link href="/provider/apply" className="btn btn-outline min-h-11">{t.s12_prov_manage_creds}</Link></p>
      </div>
    );
  }
  const admin = supabaseAdmin();
  const [res, types, pay] = await Promise.all([
    admin.from("service_orders").select("id, title, service_code, status, progress, start_date, end_date, updated_at, address").eq("provider_id", prov.id).order("updated_at", { ascending: false }).limit(100),
    loadTypes(),
    admin.from("service_payouts").select("id, order_id, gross_thb, fee_thb, net_thb, status, reference, paid_at, created_at").eq("provider_id", prov.id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (res.error) return <LoadError t={t} href="/provider" />;
  const orders = res.data ?? [];
  const byCode = Object.fromEntries(types.map((x) => [x.code, x]));
  const todo = orders.filter((o) => ["matched", "survey", "scheduled", "in_progress", "rework"].includes(o.status));
  const waiting = orders.filter((o) => ["quoted", "awaiting_deposit", "ready_for_inspection", "awaiting_retention"].includes(o.status));
  const rest = orders.filter((o) => !todo.includes(o) && !waiting.includes(o));
  const titleOf = new Map(orders.map((o) => [o.id as string, o.title as string]));
  const payouts = (pay.data ?? []).filter((p) => titleOf.has(p.order_id as string) && ["accepted", "awaiting_retention", "warranty", "closed"].includes(String(orders.find((o) => o.id === p.order_id)?.status)));
  const baht = (n: number) => `฿${Number(n).toLocaleString(ui === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10" data-testid="provider-home" data-state="approved">
      <PageHeader title={prov.name} desc={`${t.s12_prov_home_title} · ★ ${Number(prov.rating_avg).toFixed(1)} (${prov.rating_count})`} />
      <div className="mb-6 grid grid-cols-3 gap-3"><div className="card p-3 text-center"><p className="text-2xl font-bold" data-testid="pkpi-todo">{todo.length}</p><p className="text-xs text-muted">{t.s12_pkpi_todo}</p></div><div className="card p-3 text-center"><p className="text-2xl font-bold text-gold-ink">{waiting.length}</p><p className="text-xs text-muted">{t.s12_pkpi_waiting}</p></div><div className="card p-3 text-center"><p className="text-2xl font-bold text-primary">{orders.filter((o) => isFinal(o.status) || o.status === "warranty").length}</p><p className="text-xs text-muted">{t.s12_kpi_done}</p></div></div>
      {orders.length === 0 && <p className="card p-5 text-muted" data-testid="provider-empty">{t.s12_prov_no_jobs}</p>}
      <JobList t={t} ui={ui} byCode={byCode} id="pj-todo" title={t.s12_pj_todo} items={todo} />
      <JobList t={t} ui={ui} byCode={byCode} id="pj-wait" title={t.s12_pj_waiting} items={waiting} />
      <JobList t={t} ui={ui} byCode={byCode} id="pj-rest" title={t.s12_pj_rest} items={rest} />
      {payouts.length > 0 && (
        <section className="mb-6" aria-labelledby="pj-pay" data-testid="provider-payouts">
          <h2 id="pj-pay" className="font-display text-xl font-semibold">{t.s12_pj_payouts}</h2>
          <p className="mt-1 text-xs text-muted">{t.s12_pj_payouts_note}</p>
          <ul className="card mt-3 divide-y divide-line">
            {payouts.map((p) => (
              <li key={p.id as string} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm" data-testid="provider-payout" data-status={p.status as string}>
                <span className="min-w-0 flex-1 truncate">{titleOf.get(p.order_id as string)}</span>
                <span className="text-xs text-muted">{t.s12_po_gross} {baht(Number(p.gross_thb))} − {t.s12_po_fee} {baht(Number(p.fee_thb))}</span>
                <b className="tabular-nums">{baht(Number(p.net_thb))}</b>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.status === "paid" ? "bg-primary-soft text-primary" : "bg-gold-light/60 text-navy"}`}>{p.status === "paid" ? `${t.s12_po_paid_s}${p.reference ? ` · ${p.reference}` : ""}` : t.s12_po_pending_s}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
