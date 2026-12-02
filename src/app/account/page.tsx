import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChevronRight, KeyRound, MessageCircle, ShieldCheck, Lock, Briefcase, Compass } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { getProfile } from "@/lib/auth/profile";
import { authMethods } from "@/lib/auth/profile-methods";
import { PageHeader } from "@/components/PageHeader";
import { AccountForms } from "./AccountForms";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAccount };
}

export default async function AccountPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account");
  const [{ t }, profile, isAdmin] = await Promise.all([getT(), getProfile(), isAdminUser(user.id)]);
  const methods = authMethods(user);
  const method = methods[0];
  const label = method === "aivora" ? t.accountProviderAivora : method === "google" ? t.accountProviderGoogle : t.accountProviderEmail;
  const roleLabels: Record<string, string> = {
    customer: t.roleLabel_customer, owner: t.roleLabel_owner, investor: t.roleLabel_investor, agent: t.roleLabel_agent, expert: t.roleLabel_expert, provider: t.roleLabel_provider, staff: t.roleLabel_staff,
  };
  const canPassword = methods.includes("email");
  const links = [
    canPassword
      ? { href: "/account/password", icon: KeyRound, title: t.accountPassword, desc: t.passwordDesc }
      : { href: null, icon: Lock, title: t.accountPassword, desc: t.accountPasswordNone },
    { href: "/account/privacy", icon: ShieldCheck, title: t.accountPrivacy, desc: t.privacyDesc },
    { href: "/account/line", icon: MessageCircle, title: t.al_title, desc: t.al_desc },
    // บทบาทที่ต้องยื่นเอกสาร/ใบสมัครให้แอดมินอนุมัติ (เลือกเองไม่ได้)
    ...((profile?.roles ?? []).includes("agent") ? [] : [{ href: "/verify", icon: Briefcase, title: t.acc_agent_apply, desc: t.acc_agent_apply_desc }]),
    ...((profile?.roles ?? []).includes("expert") ? [] : [{ href: "/expert", icon: Compass, title: t.acc_expert_apply, desc: t.acc_expert_apply_desc }]),
    ...((profile?.roles ?? []).includes("provider") ? [] : [{ href: "/provider/apply", icon: Briefcase, title: t.acc12_provider_apply, desc: t.acc12_provider_apply_desc }]),
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.accountTitle} desc={t.accountDesc} />
      <section className="card p-5 md:p-6">
        <p className="text-sm text-muted">
          {t.accountSignedInAs} <b className="text-ink" data-testid="account-method">{label}</b>
          {method === "email" && user.email ? <> · <span data-testid="account-email">{user.email}</span></> : null}
        </p>
        <AccountForms
          t={t}
          displayName={profile?.displayName ?? ""}
          roles={(profile?.roles ?? []).map((r) => ({ value: r, label: roleLabels[r] ?? r }))}
          activeRole={profile?.activeRole ?? null}
          canAdd={(["customer", "owner", "investor"] as const).filter((r) => !(profile?.roles ?? []).includes(r)).map((r) => ({ value: r, label: roleLabels[r] }))}
        />
        {isAdmin && <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-gold-ink">{t.roleLabel_admin}</p>}
      </section>

      <ul className="mt-6 space-y-3">
        {links.map((l) => {
          const inner = (
            <>
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
                <l.icon aria-hidden className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{l.title}</p>
                <p className="text-sm text-muted">{l.desc}</p>
              </div>
              {l.href && <ChevronRight aria-hidden className="size-5 text-muted" />}
            </>
          );
          return (
            <li key={l.title}>
              {l.href ? (
                <Link href={l.href} className="card flex items-center gap-4 p-4 transition-colors hover:border-gold">{inner}</Link>
              ) : (
                <div className="card flex items-center gap-4 p-4 opacity-70">{inner}</div>
              )}
            </li>
          );
        })}
        {isAdmin && (
          <li>
            <Link href="/admin" className="btn btn-soft w-full">{t.accountAdminLink}</Link>
          </li>
        )}
      </ul>
      <form action="/auth/signout" method="post" className="mt-6">
        <button className="btn btn-ghost w-full">{t.accountSignOut}</button>
      </form>
    </div>
  );
}
