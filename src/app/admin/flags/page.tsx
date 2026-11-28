import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadFlags } from "@/lib/flags/server";
import { FEATURE_FLAGS, LISTING_FLAGS } from "@/lib/flags/flags";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { FlagToggle } from "./FlagToggle";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminFlags };
}

export default async function FlagsPage() {
  const [{ t }, flags] = await Promise.all([getT(), loadFlags({ fresh: true })]);
  const others = FEATURE_FLAGS.filter((f) => !LISTING_FLAGS.includes(f));
  return (
    <>
      <BackLink pathname="/admin/flags" t={t} />
      <PageHeader title={t.flagsTitle} desc={t.flagsDesc} />
      <section className="card p-5 md:p-6">
        <h2 className="font-semibold">{t.flagsListingTitle}</h2>
        <p className="mt-1 text-sm text-muted">{t.flagsListingDesc}</p>
        <ul className="mt-3 divide-y divide-line">
          {LISTING_FLAGS.map((f) => (
            <FlagToggle key={f} flag={f} label={t[`flag_${f}` as keyof typeof t]} on={flags[f]} t={t} />
          ))}
        </ul>
      </section>
      <section className="card mt-6 p-5 md:p-6">
        <ul className="divide-y divide-line">
          {others.map((f) => (
            <FlagToggle key={f} flag={f} label={t[`flag_${f}` as keyof typeof t]} on={flags[f]} t={t} />
          ))}
        </ul>
      </section>
    </>
  );
}
