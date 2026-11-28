import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { getProfile } from "@/lib/auth/profile";
import { needsRoleSetup } from "@/lib/auth/roles";
import { safeNext } from "@/lib/auth/redirect";
import { WelcomeForm } from "./WelcomeForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.welcomeTitle, robots: { index: false } };
}

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (!(await getUser())) redirect(`/login?next=${encodeURIComponent("/welcome")}`);
  const profile = await getProfile();
  if (profile && !needsRoleSetup(profile.roles)) redirect(next);
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-8 md:py-12">
      <WelcomeForm t={t} next={next} />
    </div>
  );
}
