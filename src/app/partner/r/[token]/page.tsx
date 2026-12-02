import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit/server";
import { hashToken, openReferral } from "@/lib/referrals/server";
import { PartnerUpdate } from "@/components/services/ReferralPanels";

export const dynamic = "force-dynamic";
const expired = (iso: string) => new Date(iso).getTime() < Date.now();
export const metadata: Metadata = { robots: { index: false, follow: false }, title: "NSpace" };

/** หน้าพันธมิตร: เข้าด้วยลิงก์ครั้งเดียวที่เจ้าหน้าที่ออกให้ (หมดอายุ 14 วัน) — เห็นเฉพาะคำขอที่ผู้ใช้ยินยอมส่งให้พันธมิตรรายนี้ */
export default async function PartnerReferralPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 20 || token.length > 80) notFound();
  const { t } = await getT();
  const admin = supabaseAdmin();
  const { data: r } = await admin.from("service_referrals").select("id, user_id, partner_id, kind, status, payload_enc, consent_text, consent_at, token_expires_at").eq("token_hash", hashToken(token)).maybeSingle();
  if (!r || !r.token_expires_at || expired(r.token_expires_at as string) || r.status === "withdrawn") notFound();
  const { data: partner } = await admin.from("referral_partners").select("name").eq("id", r.partner_id).maybeSingle();
  const p = openReferral(r.payload_enc as string | null, r.user_id as string);
  if (!p) notFound();
  await audit({ by: null, role: "system", action: "referral.partner_view", entity: "service_referrals", entityId: r.id as string });
  return (
    <div className="mx-auto max-w-2xl px-4 py-8" data-testid="partner-page">
      <h1 className="font-display text-2xl font-semibold">{t.s12_ref_partner_title}</h1>
      <p className="mt-1 text-sm text-muted">{partner?.name}</p>
      <section className="card mt-5 p-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2" data-testid="partner-lead">{Object.entries(p).filter(([, v]) => v != null && v !== "").map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{String(v)}</dd></div>)}</dl>
        <p className="mt-3 text-xs text-muted">{t.s12_ref_consent_given}: {r.consent_text as string}</p>
      </section>
      <section className="card mt-5 p-4"><h2 className="font-semibold">{t.s12_ref_pupdate}</h2><div className="mt-3"><PartnerUpdate t={t} token={token} status={r.status as string} /></div></section>
      <p className="mt-4 text-xs text-muted">{t.s12_ref_partner_note}</p>
    </div>
  );
}
