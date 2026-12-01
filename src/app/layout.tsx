import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { after } from "next/server";
import { trackEvent } from "@/lib/analytics/server";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/500.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/noto-serif-thai/500.css";
import "@fontsource/noto-serif-thai/600.css";
import "@fontsource/noto-serif-thai/700.css";
import "./globals.css";
import { getT } from "@/lib/i18n/server";
import { brandImageUrl, brandName, BUILTIN } from "@/lib/brand/brand";
import { getViewer } from "@/lib/auth/server";
import { getProfile } from "@/lib/auth/profile";
import { ClearButton } from "@/components/ClearButton";
import { UsageBeacon } from "@/components/UsageBeacon";
import { effectiveRole, needsRoleSetup } from "@/lib/auth/roles";
import { RoleGate } from "@/components/RoleGate";
import { loadFlags } from "@/lib/flags/server";
import { visibleNav } from "@/config/nav";
import { AppShell } from "@/components/AppShell";
import { unreadCount } from "@/lib/notify/unread";
import { LiveSync } from "@/components/LiveSync";
import { BusyFeedback } from "@/components/BusyFeedback";
import { InstallBanner, PwaRegister } from "@/components/InstallPrompt";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang, brand } = await getT();
  const name = brandName(brand, lang);
  const icon = brand.favicon ? brandImageUrl("favicon", brand) : null;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${name} — ${brand.tagline}`, template: `%s · ${name}` },
    description: t.appDescription,
    applicationName: name,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "black-translucent" },
    icons: icon
      ? { icon: [{ url: icon, type: "image/png" }], apple: [{ url: icon }] }
      : {
          icon: [
            { url: BUILTIN.faviconIco, sizes: "any" },
            { url: "/brand/default/favicon-32.png", type: "image/png", sizes: "32x32" },
            { url: BUILTIN.icon192, type: "image/png", sizes: "192x192" },
          ],
          apple: [{ url: BUILTIN.apple, sizes: "180x180" }],
        },
    openGraph: { siteName: name, title: name, description: t.appDescription, images: [{ url: BUILTIN.og, width: 1200, height: 630 }], locale: lang === "th" ? "th_TH" : "en_US", type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f2a3f" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1f2f" },
  ],
};

// ตั้งธีมก่อนวาดหน้าแรก (กันจอกะพริบ)
const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )ns_theme=(light|dark|system)/);var t=m?m[1]:'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [{ t, lang, ui, brand }, viewer, flags] = await Promise.all([getT(), getViewer(), loadFlags()]);
  const profile = viewer.user ? await getProfile() : null;
  if (viewer.user) { const uid = viewer.user.id; after(async () => { await trackEvent("signup", uid); await trackEvent("active", uid); }); }
  const role = viewer.user ? effectiveRole(profile?.roles, profile?.activeRole) : null;
  const items = visibleNav({ isAdmin: viewer.isAdmin, role });
  const roleOptions = (profile?.roles ?? []).map((r) => ({ value: r, label: (t as Record<string, string>)[`roleLabel_${r}`] ?? r }));
  const disabled = items.filter((i) => i.flag && !flags[i.flag]).map((i) => i.key);
  const logoUrl = brandImageUrl("logo", brand);
  const unread = viewer.user ? await unreadCount() : 0;
  return (
    <html lang={ui === "zh" ? "zh-Hans" : ui} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <AppShell
          items={items}
          disabled={disabled}
          t={t}
          lang={lang}
          ui={ui}
          logoUrl={logoUrl}
          markUrl={BUILTIN.mark}
          brandName={brand.shortName}
          tagline={brand.tagline}
          signedIn={Boolean(viewer.user)}
          unread={unread}
          roleOptions={roleOptions}
          activeRole={role}
          userLabel={viewer.user ? String(viewer.user.user_metadata?.full_name ?? viewer.user.user_metadata?.name ?? viewer.user.user_metadata?.display_name ?? viewer.user.email ?? "U") : null}
        >
          {children}
        </AppShell>
        <Suspense fallback={null}>
          <BusyFeedback markUrl={BUILTIN.mark} longText={t.busyLong} />
        </Suspense>
        <RoleGate needsRole={Boolean(profile) && needsRoleSetup(profile?.roles)} />
        {viewer.user && <LiveSync userId={viewer.user.id} isAdmin={viewer.isAdmin} />}
        <ClearButton label={t.clearInput} />
        <UsageBeacon />
        <PwaRegister />
        <InstallBanner t={t} enabled={flags.install_prompt} />
      </body>
    </html>
  );
}
