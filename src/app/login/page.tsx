import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { BUILTIN } from "@/lib/brand/brand";
import { inAppBrowser, safeNext } from "@/lib/auth/redirect";
import { authorizeUrl } from "@/lib/sso/aivora";
import { aivoraConfig } from "@/lib/sso/server";
import { LoginForm } from "./LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navLogin };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string; reason?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const inApp = inAppBrowser((await headers()).get("user-agent") ?? "");
  if (await getUser()) redirect(next);
  const { t } = await getT();
  const { hub, slug } = aivoraConfig();
  const lineUrl = authorizeUrl(hub, slug, process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live");
  return (
    <div className="mx-auto grid min-h-[80dvh] max-w-md place-items-center px-4 py-10">
      <div className="card w-full p-6 md:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BUILTIN.logoOnLight} alt="" className="mx-auto h-24 w-auto dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BUILTIN.logo} alt="" className="mx-auto hidden h-24 w-auto dark:block" />
        <LoginForm t={t} next={next} initialError={sp.error ?? null} reason={sp.reason?.replace(/[^a-z0-9_]/gi, "").slice(0, 40) ?? null} inApp={inApp} lineUrl={lineUrl} initialMode={sp.mode === "signup" ? "signup" : "signin"} />
      </div>
    </div>
  );
}
