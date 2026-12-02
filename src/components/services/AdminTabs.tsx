import Link from "next/link";
import type { Dict } from "@/lib/i18n/dict";

export function AdminServicesTabs({ t, active }: { t: Dict; active: "orders" | "providers" | "catalog" | "payouts" | "reports" | "pilot" | "referrals" }) {
  const tabs = [["orders", "/admin/services", t.s12_adm_tab_orders], ["providers", "/admin/services/providers", t.s12_adm_tab_providers], ["catalog", "/admin/services/catalog", t.s12_adm_tab_catalog], ["payouts", "/admin/services/payouts", t.s12_adm_tab_payouts], ["reports", "/admin/services/reports", t.s12_adm_tab_reports], ["pilot", "/admin/services/pilot", t.s12_adm_tab_pilot], ["referrals", "/admin/services/referrals", t.s12_adm_tab_referrals]] as const;
  return <nav className="mb-5 flex flex-wrap gap-2" aria-label={t.navAdminServices}>{tabs.map(([k, href, label]) => <Link key={k} href={href} aria-current={k === active ? "page" : undefined} className={`btn min-h-10 text-sm ${k === active ? "btn-primary" : "btn-outline"}`} data-testid={`adm-svc-tab-${k}`}>{label}</Link>)}</nav>;
}

