import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { BackLink } from "@/components/BackLink";
import { ForgotForm } from "./ForgotForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.forgotTitle };
}

export default async function ForgotPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-md px-4 py-8 md:py-12">
      <BackLink pathname="/forgot-password" t={t} />
      <div className="card mt-3 p-6 md:p-8">
        <h1 className="gold-rule font-display text-3xl font-semibold">{t.forgotTitle}</h1>
        <p className="mt-3 text-sm text-muted">{t.forgotDesc}</p>
        <ForgotForm t={t} />
      </div>
    </div>
  );
}
