"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { requireAdmin } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needStaff, needUser, type Result } from "@/lib/engage/server";
import { featureEnabled } from "@/lib/flags/server";
import { getT } from "@/lib/i18n/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { piiConfigured } from "@/lib/crypto/pii";
import { fmt } from "@/lib/i18n/dict";
import { canUseType, getType, notifyStaff } from "@/lib/services/server";
import { hashToken, newToken, PARTNER_STATUS, parseReferral, refKindOf, sealReferral } from "@/lib/referrals/server";

const rv = () => { revalidatePath("/my-services/referrals"); revalidatePath("/admin/services/referrals"); };

// ───────────────────────── ลูกค้า: ขอให้ส่งต่อ (ต้องยินยอมระบุชื่อพันธมิตร) ─────────────────────────
export async function createReferralAction(input: { code: string; partnerIds: string[]; consent: boolean; listingId?: string; form: Record<string, unknown> }): Promise<Result<{ count: number }>> {
  try {
    const user = await needUser();
    if (!(await featureEnabled("services"))) return { ok: false, code: "err_svc_off" };
    const kind = refKindOf(String(input.code));
    const type = kind ? await getType(String(input.code)) : null;
    if (!kind || !type || !type.active || type.flow !== "referral" || !(await canUseType(type, user.id))) return { ok: false, code: "err_svc_unavailable" };
    if (!input.consent) return { ok: false, code: "err_ref_consent" };
    if (!piiConfigured()) return { ok: false, code: "err_pii_not_configured" };
    const ids = [...new Set((input.partnerIds ?? []).filter(isUuid))].slice(0, 5);
    if (!ids.length) return { ok: false, code: "err_ref_partner" };
    const admin = supabaseAdmin();
    const { data: partners } = await admin.from("referral_partners").select("id, name").in("id", ids).eq("active", true).eq("kind", kind);
    if (!partners || partners.length !== ids.length) return { ok: false, code: "err_ref_partner" };
    const payload = parseReferral(kind, input.form ?? {});
    if (!payload) return { ok: false, code: "err_ref_form" };
    let listingId: string | null = null;
    if (input.listingId && isUuid(input.listingId)) { const { data: l } = await admin.from("listings").select("id").eq("id", input.listingId).is("deleted_at", null).maybeSingle(); listingId = l?.id ?? null; }
    const { count: recent } = await admin.from("service_referrals").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
    if ((recent ?? 0) >= 10) return { ok: false, code: "err_svc_too_many" };
    const { t } = await getT();
    const names = partners.map((p) => p.name as string).join(", ");
    const consentText = fmt(kind === "loan" ? t.s12_ref_consent_loan : t.s12_ref_consent_ins, { partners: names });
    const blob = sealReferral(payload, user.id);
    const rows = partners.map((p) => ({ user_id: user.id, partner_id: p.id as string, kind, listing_id: listingId, payload_enc: blob, consent_at: new Date().toISOString(), consent_text: consentText.slice(0, 1200) }));
    const ins = await admin.from("service_referrals").insert(rows).select("id");
    if (ins.error || ins.data?.length !== rows.length) throw ins.error ?? new Error("referral_failed");
    await notifyStaff("svc_referral_new", "/admin/services/referrals", `svcrf:${ins.data[0].id}`, {});
    await audit({ by: user.id, role: "customer", action: "referral.request", entity: "service_referrals", entityId: ins.data[0].id as string, detail: { kind, partners: partners.length } });
    await trackEvent("referral_requested", user.id, kind);
    rv();
    return { ok: true, count: rows.length };
  } catch (e) { return fail(e); }
}

/** ลูกค้าถอนความยินยอม: ลบข้อมูลที่เราเก็บ (พันธมิตรที่ได้รับไปแล้วต้องติดต่อพันธมิตรโดยตรง) */
export async function withdrawReferralAction(id: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const up = await supabaseAdmin().from("service_referrals").update({ status: "withdrawn", payload_enc: null, token_hash: null, token_expires_at: null }).eq("id", id).eq("user_id", user.id).not("status", "in", "(withdrawn,closed)").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    await audit({ by: user.id, role: "customer", action: "referral.withdraw", entity: "service_referrals", entityId: id });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── เจ้าหน้าที่: ออกลิงก์ให้พันธมิตร · บันทึกค่าตอบแทน ─────────────────────────
/** ออกลิงก์ครั้งเดียวให้พันธมิตร (เก็บเฉพาะแฮช · หมดอายุ 14 วัน) — แสดงลิงก์เต็มครั้งเดียว ส่งให้พันธมิตรเอง (ยังไม่มีระบบอีเมล) */
export async function issuePartnerLinkAction(id: string): Promise<Result<{ path: string }>> {
  try {
    const staff = await needStaff();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const token = newToken();
    const admin = supabaseAdmin();
    const up = await admin.from("service_referrals").update({ token_hash: hashToken(token), token_expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(), status: "sent", sent_at: new Date().toISOString() }).eq("id", id).in("status", ["new", "sent"]).not("payload_enc", "is", null).select("id, user_id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    await notifyUser(up.data[0].user_id as string, { kind: "svc_referral_update", href: "/my-services/referrals", dedupeKey: `svcrfs:${id}`, data: {} });
    await audit({ by: staff.id, role: "staff", action: "referral.send", entity: "service_referrals", entityId: id });
    rv();
    return { ok: true, path: `/partner/r/${token}` };
  } catch (e) { return fail(e); }
}
export async function updateReferralAdminAction(id: string, p: { commission_status: string; commission_thb?: string; note?: string }): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(id) || !["none", "expected", "invoiced", "received"].includes(p.commission_status)) return { ok: false, code: "err_unknown" };
    const amt = p.commission_thb === "" || p.commission_thb == null ? null : Number(p.commission_thb);
    if (amt != null && (!Number.isFinite(amt) || amt < 0 || amt > 1e9)) return { ok: false, code: "err_svc_numbers" };
    const note = p.note ? cleanText(p.note, 600) : null;
    if (p.note && !note) return { ok: false, code: "err_message_invalid" };
    const up = await supabaseAdmin().from("service_referrals").update({ commission_status: p.commission_status, commission_thb: amt, note }).eq("id", id).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_notfound" };
    await audit({ by: staff.id, role: "staff", action: "referral.commission", entity: "service_referrals", entityId: id, detail: { status: p.commission_status, amount: amt } });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function savePartnerAction(input: { id?: string; kind: string; name: string; contact_email?: string; terms_note?: string; commission_pct?: string; active: boolean }): Promise<Result> {
  try {
    const me = await requireAdmin();
    const name = cleanText(input.name, 120);
    const terms = input.terms_note ? cleanText(input.terms_note, 600) : null;
    const email = input.contact_email ? cleanText(input.contact_email, 160) : null;
    const pct = input.commission_pct === "" || input.commission_pct == null ? null : Number(input.commission_pct);
    if (!name || name.length < 2 || !["loan", "insurance"].includes(input.kind) || (input.terms_note && !terms) || (input.contact_email && !email) || (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100))) return { ok: false, code: "err_message_invalid" };
    const row = { kind: input.kind, name, terms_note: terms, contact_email: email, commission_pct: pct, active: Boolean(input.active), updated_at: new Date().toISOString() };
    const admin = supabaseAdmin();
    const r = input.id && isUuid(input.id) ? await admin.from("referral_partners").update(row).eq("id", input.id).select("id") : await admin.from("referral_partners").insert(row).select("id");
    if (r.error || r.data?.length !== 1) throw r.error ?? new Error("partner_failed");
    await audit({ by: me.id, role: "admin", action: "settings.referral_partner", entity: "referral_partners", entityId: r.data[0].id as string, detail: { active: row.active } });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── พันธมิตร (ลิงก์ครั้งเดียว ไม่ต้องล็อกอิน) ─────────────────────────
export async function partnerUpdateAction(token: string, status: string, ref?: string): Promise<Result> {
  try {
    if (typeof token !== "string" || token.length < 20 || token.length > 80 || !(PARTNER_STATUS as readonly string[]).includes(status)) return { ok: false, code: "err_unknown" };
    const r = ref ? cleanText(ref, 120) : null;
    if (ref && !r) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: row } = await admin.from("service_referrals").select("id, user_id, status, token_expires_at").eq("token_hash", hashToken(token)).maybeSingle();
    if (!row || !row.token_expires_at || new Date(row.token_expires_at as string).getTime() < Date.now() || ["withdrawn"].includes(row.status as string)) return { ok: false, code: "err_ref_link" };
    const up = await admin.from("service_referrals").update({ status, partner_ref: r }).eq("id", row.id).neq("status", "withdrawn").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    await notifyUser(row.user_id as string, { kind: "svc_referral_update", href: "/my-services/referrals", dedupeKey: `svcrfu:${row.id}:${status}`, data: {} });
    await audit({ by: null, role: "system", action: "referral.partner_update", entity: "service_referrals", entityId: row.id as string, detail: { status } });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}
