import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadProviderConfig } from "@/lib/fengshui/provider";
import { piiConfigured } from "@/lib/crypto/pii";
import { loadFlags } from "@/lib/flags/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { ProviderForm } from "./ProviderForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_fs_title };
}

export default async function AdminFengShuiPage() {
  const [{ t }, cfg, flags] = await Promise.all([getT(), loadProviderConfig(), loadFlags({ fresh: true })]);
  return (
    <>
      <BackLink pathname="/admin/feng-shui" t={t} />
      <PageHeader title={t.adm_fs_title} desc={t.adm_fs_desc} />
      {!piiConfigured() && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning" data-testid="adm-fs-pii-off">{t.adm_fs_pii_off}</p>}
      {!flags.feng_shui_external && <p role="note" className="mb-4 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning" data-testid="adm-fs-flag-off">{t.adm_fs_flag_off}</p>}
      <ProviderForm t={t} cfg={cfg} />
    </>
  );
}
