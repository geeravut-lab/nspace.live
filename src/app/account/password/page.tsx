import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { authMethods } from "@/lib/auth/profile-methods";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PasswordForm } from "@/components/PasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.passwordTitle };
}

export default async function ChangePasswordPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account/password");
  if (!authMethods(user).includes("email")) redirect("/account");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-lg px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/account/password" t={t} />
      <PageHeader title={t.passwordTitle} desc={t.passwordDesc} />
      <PasswordForm t={t} mode="change" />
    </div>
  );
}
