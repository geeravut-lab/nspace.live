import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { BUILTIN } from "@/lib/brand/brand";
import { LoginForm } from "./LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navLogin };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  if (await getUser()) redirect(next);
  const { t } = await getT();
  return (
    <div className="mx-auto grid min-h-[80dvh] max-w-md place-items-center px-4 py-10">
      <div className="card w-full p-6 md:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BUILTIN.logoOnLight} alt="" className="mx-auto h-24 w-auto dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BUILTIN.logo} alt="" className="mx-auto hidden h-24 w-auto dark:block" />
        <LoginForm t={t} next={next} initialError={sp.error ?? null} initialMode={sp.mode === "signup" ? "signup" : "signin"} />
      </div>
    </div>
  );
}
