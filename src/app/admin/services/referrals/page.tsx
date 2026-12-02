import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit/server";
import { getUser } from "@/lib/auth/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { CommissionForm, IssueLink, PartnerEditor } from "@/components/services/ReferralPanels";
import { openReferral } from "@/lib/referrals/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_adm_tab_referrals };
}
const baht = (n: number | null) => (n == null ? "—" : `฿${Number(n).toLocaleString("th-TH")}`);

export default async function AdminReferralsPage() {
  const { t } = await getT();
  const admin = supabaseAdmin();
  const [{ data: rows, error }, { data: partners }, me] = await Promise.all([
    admin.from("service_referrals").select("id, user_id, partner_id, kind, status, payload_enc, partner_ref, commission_status, commission_thb, note, sent_at, created_at, listing_id").order("created_at", { ascending: false }).limit(100),
    admin.from("referral_partners").select("id, kind, name, contact_email, terms_note, commission_pct, active, is_demo").order("created_at"),
    getUser(),
  ]);
  if (error) return <LoadError t={t} href="/admin/services/referrals" />;
  const pname = new Map((partners ?? []).map((p) => [p.id as string, p.name as string]));
  const view = (rows ?? []).filter((r) => r.payload_enc);
  if (view.length) await audit({ by: me?.id ?? null, role: "staff", action: "referral.view", entity: "service_referrals", entityId: null, detail: { n: view.length } });
  const money = (r: { commission_thb: unknown }) => (r.commission_thb == null ? null : Number(r.commission_thb));
  return (
    <>
      <BackLink pathname="/admin/services/referrals" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_referrals_desc} />
      <AdminServicesTabs t={t} active="referrals" />
      <h2 className="font-display text-xl font-semibold">{t.s12_ref_queue}</h2>
      <ul className="mt-3 space-y-3" data-testid="ref-queue">
        {(rows ?? []).length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {(rows ?? []).map((r) => {
          const p = openReferral(r.payload_enc as string | null, r.user_id as string);
          return (
            <li key={r.id as string} className="card p-4" data-testid="ref-item" data-status={r.status as string}>
              <div className="flex flex-wrap items-center justify-between gap-2"><b>{pname.get(r.partner_id as string)}</b><span className="rounded-full bg-gold-light/60 px-2.5 py-0.5 text-xs font-semibold text-navy">{(t as Record<string, string>)[`s12_ref_st_${r.status}`]}</span></div>
              {p ? <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{Object.entries(p).filter(([, v]) => v != null && v !== "").map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{String(v)}</dd></div>)}</dl> : <p className="mt-2 text-sm text-muted">{t.s12_ref_erased}</p>}
              {r.partner_ref ? <p className="mt-1 text-xs">{t.s12_ref_pref}: {r.partner_ref as string}</p> : null}
              {p && ["new", "sent"].includes(r.status as string) && <div className="mt-3"><IssueLink t={t} id={r.id as string} /></div>}
              <CommissionForm t={t} id={r.id as string} status={r.commission_status as string} amount={money(r)} note={(r.note as string | null) ?? null} />
              <p className="mt-1 text-xs text-muted">{t.s12_ref_comm}: {baht(money(r))}</p>
            </li>
          );
        })}
      </ul>
      <h2 className="mt-8 font-display text-xl font-semibold">{t.s12_ref_partners_admin}</h2>
      <p className="mt-1 text-sm text-muted">{t.s12_ref_partners_note}</p>
      <ul className="mt-3 space-y-3" data-testid="partner-list">
        {(partners ?? []).map((p) => <li key={p.id as string} className="card p-4" data-demo={p.is_demo ? "1" : "0"}><PartnerEditor t={t} p={{ id: p.id as string, kind: p.kind as string, name: p.name as string, contact_email: p.contact_email as string | null, terms_note: p.terms_note as string | null, commission_pct: p.commission_pct == null ? null : Number(p.commission_pct), active: p.active as boolean, is_demo: p.is_demo as boolean }} /></li>)}
        <li className="card p-4"><h3 className="mb-2 font-semibold">{t.s12_ref_partner_new}</h3><PartnerEditor t={t} /></li>
      </ul>
    </>
  );
}
