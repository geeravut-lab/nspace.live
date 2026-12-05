import Link from "next/link";
import type { Metadata } from "next";
import { BarChart3, Building2, ChevronRight, CreditCard, History, Palette, Scale, ToggleRight, UserCog, Users, Wallet } from "lucide-react";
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
    { href: "/admin/users", icon: UserCog, title: t.usr_title, desc: t.usr_desc },
    { href: "/admin/audit", icon: History, title: t.aud_title, desc: t.aud_desc },
    { href: "/admin/analytics", icon: BarChart3, title: t.an_title, desc: t.an_desc },
    { href: "/admin/payments", icon: CreditCard, title: t.navAdminPayments, desc: t.pay_adm_desc },
    { href: "/admin/deals", icon: Scale, title: t.navAdminDeals, desc: t.dl_adm_desc },
    { href: "/admin/pricing", icon: Wallet, title: t.navAdminPricing, desc: t.pr_desc },
    { href: "/admin/partners", icon: Users, title: t.navAdminPartners, desc: t.pt_desc },
    { href: "/admin/status", icon: BarChart3, title: t.navAdminStatus, desc: t.sth_desc },
    { href: "/admin/incidents", icon: History, title: t.navAdminIncidents, desc: t.inc9_desc },
    { href: "/admin/experts", icon: Users, title: t.navAdminExperts, desc: t.ex_adm_desc },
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
