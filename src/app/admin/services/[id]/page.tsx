import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BackLink } from "@/components/BackLink";
import { isUuid } from "@/lib/engage/server";
import { orderAccess } from "@/lib/services/server";
import { loadBundle } from "@/lib/services/bundle";
import { OrderView } from "@/components/services/OrderView";
import { CoordinatorForm, DisputeResolve, MatchForm, StaffCancel } from "@/components/services/AdminPanels";
import { isFinal } from "@/lib/services/rules";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminServices };
}

export default async function AdminServiceOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireAdminPage();
  if (!isUuid(id)) notFound();
  const a = await orderAccess(user.id, id);
  if (!a) notFound();
  const { t, lang, ui } = await getT();
  const admin = supabaseAdmin();
  const b = await loadBundle(a.order, "staff", user.id);
  const [{ data: cust }, { data: provs }] = await Promise.all([
    admin.from("profiles").select("display_name").eq("id", a.order.customer_id).maybeSingle(),
    admin.from("service_providers").select("id, name, rating_avg, status, provinces, service_codes").eq("status", "approved").order("rating_avg", { ascending: false }).limit(100),
  ]);
  const o = a.order;
  const opts = (provs ?? []).map((p) => ({ id: p.id as string, name: p.name as string, rating: Number(p.rating_avg), fit: (p.service_codes ?? []).includes(o.service_code) && (!o.province || !(p.provinces ?? []).length || (p.provinces ?? []).includes(o.province)) }));
  const openDisputes = b.disputes.filter((d) => d.status === "open");
  return (
    <>
      <BackLink pathname={`/admin/services/${id}`} t={t} />
      <div className="space-y-5">
        <section className="card border-gold p-4 md:p-5" data-testid="adm-svc-actions">
          <h2 className="font-display text-xl font-semibold">{t.s12_adm_actions}</h2>
          {["requested", "matched"].includes(o.status) && <div className="mt-3"><h3 className="text-sm font-semibold">{t.s12_match_title}</h3><div className="mt-2"><MatchForm t={t} orderId={o.id} providers={opts} current={o.provider_id} /></div></div>}
          {o.status === "ready_for_inspection" && o.needs_coordinator && <div className="mt-3"><h3 className="text-sm font-semibold">{t.s12_coord_title}</h3><p className="text-sm text-muted">{t.s12_coord_desc}</p><div className="mt-2"><CoordinatorForm t={t} orderId={o.id} /></div></div>}
          {openDisputes.map((d) => <div key={d.id} className="mt-3 rounded-xl border border-danger/40 p-3"><h3 className="text-sm font-semibold">{t.s12_dispute_admin}</h3><p className="mt-1 text-sm">{d.reason}</p><DisputeResolve t={t} disputeId={d.id} backOptions={[d.from_status ?? "in_progress", "in_progress", "rework", "ready_for_inspection", "warranty", "closed", "cancelled"].filter((x, i, arr) => arr.indexOf(x) === i)} /></div>)}
          {!isFinal(o.status) && <details className="mt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm text-danger">{t.s12_cancel_order}</summary><div className="mt-2"><StaffCancel t={t} orderId={o.id} /></div></details>}
          {["requested", "matched"].includes(o.status) === false && !openDisputes.length && !(o.status === "ready_for_inspection" && o.needs_coordinator) && isFinal(o.status) && <p className="mt-2 text-sm text-muted">{t.s12_adm_no_actions}</p>}
        </section>
        <OrderView t={t} lang={lang} ui={ui} order={o} viewer="staff" b={b} userId={user.id} customerName={cust?.display_name ?? null} />
      </div>
    </>
  );
}
