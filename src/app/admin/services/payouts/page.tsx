import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { PayoutForm } from "@/components/services/AdminPanels";
import { payoutReady } from "@/lib/services/rules";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_adm_tab_payouts };
}
const baht = (n: number, lang: string) => `฿${Number(n).toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;

export default async function AdminPayoutsPage() {
  const { t, lang } = await getT();
  const admin = supabaseAdmin();
  const { data: pays, error } = await admin.from("service_payouts").select("id, order_id, provider_id, gross_thb, fee_thb, net_thb, status, reference, note, paid_at, created_at").order("created_at", { ascending: false }).limit(200);
  if (error) return <LoadError t={t} href="/admin/services/payouts" />;
  const orderIds = [...new Set((pays ?? []).map((p) => p.order_id as string))], provIds = [...new Set((pays ?? []).map((p) => p.provider_id as string))];
  const [{ data: orders }, { data: provs }, { data: ms }] = await Promise.all([
    orderIds.length ? admin.from("service_orders").select("id, title, status").in("id", orderIds) : Promise.resolve({ data: [] }),
    provIds.length ? admin.from("service_providers").select("id, name").in("id", provIds) : Promise.resolve({ data: [] }),
    orderIds.length ? admin.from("service_milestones").select("order_id, amount_thb").in("order_id", orderIds).eq("status", "paid") : Promise.resolve({ data: [] }),
  ]);
  const ord = new Map((orders ?? []).map((o) => [o.id as string, o]));
  const prov = new Map((provs ?? []).map((p) => [p.id as string, p.name as string]));
  const collected = new Map<string, number>();
  for (const m of ms ?? []) collected.set(m.order_id as string, (collected.get(m.order_id as string) ?? 0) + Number(m.amount_thb));
  // แสดงเฉพาะใบงานที่รับมอบแล้ว (รายการที่สร้างไว้ล่วงหน้าแต่รับมอบไม่สำเร็จไม่ขึ้นรอจ่าย)
  const live = (pays ?? []).filter((p) => ["accepted", "awaiting_retention", "warranty", "closed"].includes(String(ord.get(p.order_id as string)?.status)));
  const pending = live.filter((p) => p.status === "pending"), paid = live.filter((p) => p.status === "paid");
  const sum = (xs: typeof live) => xs.reduce((s, p) => s + Number(p.net_thb), 0);
  return (
    <>
      <BackLink pathname="/admin/services/payouts" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_payouts_desc} />
      <AdminServicesTabs t={t} active="payouts" />
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="card p-4"><p className="text-xs text-muted">{t.s12_po_pending_total}</p><p className="text-2xl font-semibold tabular-nums" data-testid="po-pending-total">{baht(sum(pending), lang)}</p><p className="text-xs text-muted">{pending.length} {t.s12_po_items}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">{t.s12_po_paid_total}</p><p className="text-2xl font-semibold tabular-nums" data-testid="po-paid-total">{baht(sum(paid), lang)}</p><p className="text-xs text-muted">{paid.length} {t.s12_po_items}</p></div>
      </div>
      <h2 className="font-display text-xl font-semibold">{t.s12_po_pending}</h2>
      <ul className="mt-3 space-y-3" data-testid="po-pending">
        {pending.length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {pending.map((p) => {
          const o = ord.get(p.order_id as string);
          const got = collected.get(p.order_id as string) ?? 0;
          return (
            <li key={p.id as string} className="card p-4" data-testid="po-row" data-order={p.order_id as string} data-status="pending">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><Link href={`/admin/services/${p.order_id}`} className="font-semibold underline">{o?.title ?? p.order_id as string}</Link><span className="text-sm text-muted">{prov.get(p.provider_id as string)}</span></div>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-muted">{t.s12_po_gross}</dt><dd className="tabular-nums">{baht(Number(p.gross_thb), lang)}</dd></div>
                <div><dt className="text-xs text-muted">{t.s12_po_fee}</dt><dd className="tabular-nums">−{baht(Number(p.fee_thb), lang)}</dd></div>
                <div><dt className="text-xs text-muted">{t.s12_po_net}</dt><dd className="font-semibold tabular-nums" data-testid="po-net">{baht(Number(p.net_thb), lang)}</dd></div>
                <div><dt className="text-xs text-muted">{t.s12_po_collected}</dt><dd className="tabular-nums">{baht(got, lang)}</dd></div>
              </dl>
              <PayoutForm t={t} payoutId={p.id as string} ready={payoutReady(got, Number(p.net_thb))} />
            </li>
          );
        })}
      </ul>
      <h2 className="mt-8 font-display text-xl font-semibold">{t.s12_po_paid}</h2>
      <ul className="mt-3 divide-y divide-line card" data-testid="po-paid">
        {paid.length === 0 && <li className="p-4 text-muted">{t.aud_empty}</li>}
        {paid.map((p) => (
          <li key={p.id as string} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm" data-testid="po-row" data-status="paid">
            <span className="min-w-0 flex-1">{ord.get(p.order_id as string)?.title} · {prov.get(p.provider_id as string)}</span>
            <b className="tabular-nums">{baht(Number(p.net_thb), lang)}</b><span className="text-xs text-muted">{p.reference} · {p.paid_at ? new Date(p.paid_at as string).toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeZone: "Asia/Bangkok" }) : ""}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
