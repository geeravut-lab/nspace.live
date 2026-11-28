import Link from "next/link";
import type { Metadata } from "next";
import { Building2, ChevronRight, Palette, Scale, ToggleRight, Users } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminHome };
}

export default async function AdminHome() {
  const { t } = await getT();
  const cards = [
    { href: "/admin/branding", icon: Palette, title: t.brandingTitle, desc: t.brandingDesc },
    { href: "/admin/listings?status=pending_review", icon: Building2, title: t.adm_title, desc: t.adm_desc },
    { href: "/admin/legal", icon: Scale, title: t.adm_legal_title, desc: t.adm_legal_desc },
    { href: "/admin/admins", icon: Users, title: t.adminAdminsTitle, desc: t.adminAdminsDesc },
    { href: "/admin/flags", icon: ToggleRight, title: t.flagsTitle, desc: t.flagsDesc },
  ];
  return (
    <>
      <PageHeader title={t.adminTitle} desc={t.adminDesc} />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="card flex items-start gap-4 p-5 transition-colors hover:border-gold">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
              <c.icon aria-hidden className="size-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">{c.title}</h2>
              <p className="mt-1 text-sm text-muted">{c.desc}</p>
            </div>
            <ChevronRight aria-hidden className="mt-1 size-5 text-muted" />
          </Link>
        ))}
      </div>
    </>
  );
}
