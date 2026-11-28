import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { brandImageUrl, BUILTIN } from "@/lib/brand/brand";
import { BrandingForm } from "./BrandingForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminBranding };
}

export default async function BrandingPage() {
  const { t, brand } = await getT();
  return (
    <>
      <BackLink pathname="/admin/branding" t={t} />
      <PageHeader title={t.brandingTitle} desc={t.brandingDesc} />
      <BrandingForm
        t={t}
        names={{ nameTh: brand.nameTh, nameEn: brand.nameEn, shortName: brand.shortName, tagline: brand.tagline }}
        logo={{ url: brandImageUrl("logo", brand), custom: Boolean(brand.logo) }}
        favicon={{ url: brand.favicon ? brandImageUrl("favicon", brand) : BUILTIN.icon512, custom: Boolean(brand.favicon) }}
      />
    </>
  );
}
