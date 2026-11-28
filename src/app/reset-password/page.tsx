import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { PasswordForm } from "@/components/PasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.resetTitle, robots: { index: false } };
}

export default async function ResetPasswordPage() {
  const [{ t }, user] = await Promise.all([getT(), getUser()]);
  return (
    <div className="mx-auto max-w-md px-4 py-8 md:py-12">
      <h1 className="gold-rule font-display text-3xl font-semibold">{t.resetTitle}</h1>
      <div className="mt-6">
        {user ? (
          <PasswordForm t={t} mode="reset" />
        ) : (
          <div className="card p-6" data-testid="reset-nosession">
            <p className="text-muted">{t.resetNoSession}</p>
            <Link href="/forgot-password" className="btn btn-primary mt-4">{t.forgotTitle}</Link>
          </div>
        )}
      </div>
    </div>
  );
}
