import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { TypeEditor } from "@/components/services/AdminPanels";
import { loadTypes } from "@/lib/services/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminServices };
}

export default async function AdminCatalogPage() {
  const [{ t }, types] = await Promise.all([getT(), loadTypes()]);
  return (
    <>
      <BackLink pathname="/admin/services/catalog" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_catalog_desc} />
      <AdminServicesTabs t={t} active="catalog" />
      <div className="space-y-2" data-testid="adm-catalog">
        {types.map((x) => <TypeEditor key={x.code} t={t} row={{ code: x.code, num: x.num, flow: x.flow, wave: x.wave, active: x.active, name_th: x.name_th, name_en: x.name_en, name_zh: x.name_zh ?? undefined, desc_th: x.desc_th ?? undefined, desc_en: x.desc_en ?? undefined, price_mode: x.price_mode, base_price: x.base_price, fee_pct: x.fee_pct, deposit_pct: x.deposit_pct, progress_pct: x.progress_pct, handover_pct: x.handover_pct, retention_pct: x.retention_pct, warranty_days: x.warranty_days, min_photos: x.min_photos, requires_license: x.requires_license, visits: x.visits, visit_every_days: x.visit_every_days, audience: x.audience, report_mode: x.report_mode, recheck: x.recheck, options: x.options, unit_th: x.unit_th ?? undefined, unit_en: x.unit_en ?? undefined }} />)}
      </div>
    </>
  );
}
