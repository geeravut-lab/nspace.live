import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PartnersPanel, type PartnerView } from "./PartnersPanel";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminPartners };
}
const nowMs = () => Date.now();

export default async function PartnersPage() {
  await requireAdminPage();
  const { t } = await getT();
  const sb = supabaseAdmin();
  const month = new Date(nowMs() + 7 * 3600_000).toISOString().slice(0, 7) + "-01";
  const [{ data: ps }, { data: ks }, { data: us }, { data: inv }] = await Promise.all([
    sb.from("api_partners").select("*").order("created_at", { ascending: false }).limit(100),
    sb.from("api_keys").select("id, partner_id, label, prefix, revoked_at, last_used_at, created_at").order("created_at", { ascending: false }),
    sb.from("api_usage").select("partner_id, endpoint, calls").eq("month", month),
    sb.from("api_invoices").select("id, partner_id, period, calls, included, overage_calls, amount_thb, status").order("period", { ascending: false }).limit(300),
  ]);
  const partners: PartnerView[] = (ps ?? []).map((p) => ({
    id: p.id, name: p.name, note: p.note ?? "", status: p.status, quota: p.monthly_quota, hardLimit: p.hard_limit, baseFee: Number(p.base_fee_thb), overage: Number(p.overage_thb), ratePerMin: p.rate_per_min,
    origins: (p.allowed_origins as string[]).join("\n"), brand: p.brand ?? {}, widgetToken: p.widget_token,
    keys: (ks ?? []).filter((k) => k.partner_id === p.id),
    used: (us ?? []).filter((u) => u.partner_id === p.id).reduce((s, u) => s + u.calls, 0),
    invoices: (inv ?? []).filter((i) => i.partner_id === p.id).map((i) => ({ ...i, amount_thb: Number(i.amount_thb) })),
  }));
  return (
    <>
      <BackLink pathname="/admin/partners" t={t} />
      <PageHeader title={t.navAdminPartners} desc={t.pt_desc} />
      <PartnersPanel t={t} partners={partners} />
    </>
  );
}
