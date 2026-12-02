import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { WithdrawReferral } from "@/components/services/ReferralPanels";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_ref_my_title, robots: { index: false } };
}

export default async function MyReferralsPage() {
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/my-services/referrals");
  const admin = supabaseAdmin();
  const { data, error } = await admin.from("service_referrals").select("id, partner_id, kind, status, consent_at, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  if (error) return <LoadError t={t} href="/my-services/referrals" />;
  const ids = [...new Set((data ?? []).map((r) => r.partner_id as string))];
  const { data: ps } = ids.length ? await admin.from("referral_partners").select("id, name").in("id", ids) : { data: [] };
  const name = new Map((ps ?? []).map((p) => [p.id as string, p.name as string]));
  const fmtD = (s: string) => new Date(s).toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeZone: "Asia/Bangkok" });
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="my-referrals">
      <BackLink pathname="/my-services/referrals" t={t} />
      <PageHeader title={t.s12_ref_my_title} desc={t.s12_ref_my_desc} />
      <ul className="space-y-3">
        {(data ?? []).length === 0 && <li className="card p-5 text-muted" data-testid="ref-empty">{t.s12_ref_my_empty} <Link href="/services" className="underline">{t.s12_ls_all}</Link></li>}
        {(data ?? []).map((r) => (
          <li key={r.id as string} className="card p-4" data-testid="ref-row" data-status={r.status as string} data-kind={r.kind as string}>
            <div className="flex flex-wrap items-center justify-between gap-2"><b>{name.get(r.partner_id as string)}</b><span className="rounded-full bg-gold-light/60 px-2.5 py-0.5 text-xs font-semibold text-navy">{(t as Record<string, string>)[`s12_ref_st_${r.status}`]}</span></div>
            <p className="mt-1 text-xs text-muted">{(t as Record<string, string>)[`s12_ref_k_${r.kind === "loan" ? "loan" : "ins"}`]} · {fmtD(r.created_at as string)}</p>
            {!["withdrawn", "closed"].includes(r.status as string) && <div className="mt-3"><WithdrawReferral t={t} id={r.id as string} /></div>}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">{t.s12_ref_withdraw_note}</p>
    </div>
  );
}
