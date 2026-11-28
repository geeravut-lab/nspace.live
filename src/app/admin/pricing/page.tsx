import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { loadPrices, loadPaymentTarget } from "@/lib/pay/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PricingForm } from "./PricingForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminPricing };
}

export default async function PricingPage() {
  await requireAdminPage();
  const [{ t, lang }, prices, target] = await Promise.all([getT(), loadPrices(), loadPaymentTarget()]);
  const rows = Object.values(prices).sort((a, b) => a.code.localeCompare(b.code)).map((p) => ({ code: p.code, label: lang === "th" ? p.label_th : p.label_en, amount: p.amount_thb, active: p.active }));
  return (
    <>
      <BackLink pathname="/admin/pricing" t={t} />
      <PageHeader title={t.navAdminPricing} desc={t.pr_desc} />
      <PricingForm t={t} rows={rows} promptpay={target.promptpay} accountName={target.accountName} />
    </>
  );
}
