import type { Metadata } from "next";
import { Apple, Monitor, Smartphone } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { BackLink } from "@/components/BackLink";
import { InstallAction } from "@/components/InstallPrompt";
import { BUILTIN, brandImageUrl } from "@/lib/brand/brand";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navInstall };
}

export default async function InstallPage() {
  const { t, brand } = await getT();
  const icon = brand.favicon ? brandImageUrl("favicon", brand) : BUILTIN.icon512;
  const guides = [
    { icon: Apple, title: t.installIosTitle, steps: [t.installIos1, t.installIos2, t.installIos3] },
    { icon: Smartphone, title: t.installAndroidTitle, steps: [t.installAndroid1, t.installAndroid2] },
    { icon: Monitor, title: t.installDesktopTitle, steps: [t.installDesktop1] },
  ];
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/install" t={t} />
      <section className="navy-hero mt-3 rounded-3xl px-6 py-10 text-center md:px-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" className="mx-auto size-24 rounded-[22px] shadow-2xl ring-1 ring-gold/40" />
        <h1 className="mt-5 font-display text-3xl font-semibold text-on-navy md:text-4xl">{t.installTitle}</h1>
        <p className="mx-auto mt-3 max-w-md text-on-navy-muted">{t.installDesc}</p>
        <div className="mt-7 flex justify-center">
          <InstallAction t={t} />
        </div>
      </section>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {guides.map((g) => (
          <section key={g.title} className="card p-5">
            <g.icon aria-hidden className="size-6 text-gold-ink" strokeWidth={1.6} />
            <h2 className="mt-3 font-semibold">{g.title}</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
              {g.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
