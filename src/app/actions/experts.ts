"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needStaff, needUser, type Result } from "@/lib/engage/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { createPayment } from "@/lib/pay/server";
import { platformFee } from "@/lib/pay/rules";
import { setGrantedRole } from "@/lib/auth/grant";

const SPECIALTIES = ["residential", "condo", "land", "commercial", "renovation", "date_selection", "family_analysis"] as const;
const MODES = ["online", "onsite", "both"] as const;

export async function applyExpertAction(input: { headline: string; bio?: string; specialties: string[]; feeThb: number; mode: string; province?: string }): Promise<Result> {
  try {
    const user = await needUser();
    const headline = cleanText(input.headline, 120);
    const bio = input.bio ? cleanText(input.bio, 1500) : null;
    if (!headline || headline.length < 3 || (input.bio && !bio)) return { ok: false, code: "err_message_invalid" };
    if (!(MODES as readonly string[]).includes(input.mode)) return { ok: false, code: "err_unknown" };
    const spec = [...new Set((input.specialties ?? []).filter((s) => (SPECIALTIES as readonly string[]).includes(s)))].slice(0, 8);
    if (!Number.isFinite(input.feeThb) || input.feeThb < 0 || input.feeThb > 100000) return { ok: false, code: "err_expert_fee" };
    const admin = supabaseAdmin();
    const { data: cur } = await admin.from("experts").select("status").eq("user_id", user.id).maybeSingle();
    const row = { headline, bio, specialties: spec, fee_thb: input.feeThb, mode: input.mode, province: input.province && /^[a-z_]{2,40}$/.test(input.province) ? input.province : null };
    // แก้โปรไฟล์ที่อนุมัติแล้ว → กลับไป "รอตรวจ" (ข้อมูลที่ยังไม่ตรวจต้องไม่ขึ้นสาธารณะ)
    const q = cur
      ? admin.from("experts").update({ ...row, status: "pending", reviewed_by: null, reviewed_at: null }).eq("user_id", user.id)
      : admin.from("experts").insert({ ...row, user_id: user.id });
    const r = await q.select("user_id");
    if (r.error || r.data?.length !== 1) throw r.error ?? new Error("expert_apply_failed");
    await audit({ by: user.id, action: "expert.apply", entity: "experts", entityId: user.id });
    revalidatePath("/expert");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function reviewExpertAction(userId: string, decision: "approved" | "rejected"): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(userId) || (decision !== "approved" && decision !== "rejected")) return { ok: false, code: "err_unknown" };
    if (userId === staff.id) return { ok: false, code: "err_self_review" };
    const up = await supabaseAdmin().from("experts").update({ status: decision, reviewed_by: staff.id, reviewed_at: new Date().toISOString() }).eq("user_id", userId).eq("status", "pending").select("user_id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_expert_state" };
    // อนุมัติ = ได้บทบาทซินแส (เมนู "งานซินแสของฉัน"); ไม่อนุมัติ = ถอนบทบาท — ใบสมัครที่ยังไม่ตรวจไม่มีบทบาท
    if (!(await setGrantedRole(userId, "expert", decision === "approved"))) throw new Error("expert_role_update_failed");
    await notifyUser(userId, { kind: decision === "approved" ? "expert_approved" : "expert_rejected", href: "/expert", dedupeKey: `ex:${userId}:${decision}` });
    await audit({ by: staff.id, role: "staff", action: decision === "approved" ? "expert.approve" : "expert.reject", entity: "experts", entityId: userId, detail: { role: "expert", granted: decision === "approved" } });
    revalidatePath("/admin/experts"); revalidatePath("/experts");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function bookConsultationAction(input: { expertId: string; mode: string; startsAt: string; listingId?: string }): Promise<Result<{ id: string; paymentId?: string }>> {
  try {
    const user = await needUser();
    if (!isUuid(input.expertId)) return { ok: false, code: "err_unknown" };
    if (input.expertId === user.id) return { ok: false, code: "err_self_action" };
    if (input.mode !== "online" && input.mode !== "onsite") return { ok: false, code: "err_unknown" };
    const t = new Date(input.startsAt);
    if (Number.isNaN(t.getTime()) || t.getTime() < Date.now() + 3600_000 || t.getTime() > Date.now() + 90 * 86_400_000) return { ok: false, code: "err_viewing_time" };
    const admin = supabaseAdmin();
    const { data: ex } = await admin.from("experts").select("user_id, fee_thb, mode, commission_pct, status").eq("user_id", input.expertId).maybeSingle();
    if (!ex || ex.status !== "approved") return { ok: false, code: "err_expert_notfound" };
    if (ex.mode !== "both" && ex.mode !== input.mode) return { ok: false, code: "err_expert_mode" };
    let listingId: string | null = null;
    if (input.listingId) {
      if (!isUuid(input.listingId)) return { ok: false, code: "err_listing_notfound" };
      const { data: l } = await admin.from("listings").select("id").eq("id", input.listingId).maybeSingle();
      listingId = l?.id ?? null;
    }
    const fee = Number(ex.fee_thb);
    const ins = await admin.from("consultations").insert({ expert_id: ex.user_id, client_id: user.id, listing_id: listingId, mode: input.mode, starts_at: t.toISOString(), fee_thb: fee, platform_fee_thb: platformFee(fee, Number(ex.commission_pct)), status: fee === 0 ? "confirmed" : "requested" }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("consult_failed");
    const id = ins.data[0].id as string;
    let paymentId: string | undefined;
    if (fee > 0) {
      paymentId = await createPayment({ userId: user.id, kind: "expert", amount: fee, refType: "consultation", refId: id });
      await admin.from("consultations").update({ payment_id: paymentId }).eq("id", id).select("id");
    } else await notifyUser(ex.user_id, { kind: "consult_confirmed", href: "/expert", dedupeKey: `cc:${id}` });
    await trackEvent("expert_booked", user.id);
    await audit({ by: user.id, role: "customer", action: "expert.book", entity: "consultations", entityId: id, detail: { fee } });
    revalidatePath("/experts");
    return { ok: true, id, paymentId };
  } catch (e) { return fail(e); }
}

export async function completeConsultationAction(id: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: c } = await admin.from("consultations").select("id, expert_id, client_id, status, starts_at").eq("id", id).maybeSingle();
    if (!c || c.expert_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (c.status !== "confirmed") return { ok: false, code: "err_consult_state" };
    const up = await admin.from("consultations").update({ status: "completed" }).eq("id", id).eq("status", "confirmed").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_consult_state" };
    await notifyUser(c.client_id, { kind: "consult_done", href: "/experts", dedupeKey: `cd:${id}` });
    await audit({ by: user.id, action: "expert.complete", entity: "consultations", entityId: id });
    revalidatePath("/expert");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function reviewConsultationAction(id: string, rating: number, comment?: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || !Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, code: "err_unknown" };
    const text = comment ? cleanText(comment, 600) : null;
    if (comment && !text) return { ok: false, code: "err_message_invalid" };
    const up = await supabaseAdmin().from("consultations").update({ rating, comment: text }).eq("id", id).eq("client_id", user.id).eq("status", "completed").is("rating", null).select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_consult_state" };
    await trackEvent("review_posted", user.id, "expert");
    revalidatePath("/experts");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** แอดมิน/ทีมงานแก้โปรไฟล์ซินแสได้ทุกสถานะ (ไม่ย้อนกลับไป "รอตรวจ" — ผู้ตรวจเป็นคนแก้เอง) · ตรวจสิทธิ์ที่ server + audit */
export async function adminUpdateExpertAction(userId: string, input: { headline: string; bio?: string; specialties: string[]; feeThb: number; mode: string; commissionPct: number }): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(userId)) return { ok: false, code: "err_unknown" };
    const headline = cleanText(input.headline, 120);
    const bio = input.bio ? cleanText(input.bio, 1500) : null;
    if (!headline || headline.length < 3 || (input.bio && !bio)) return { ok: false, code: "err_message_invalid" };
    if (!(MODES as readonly string[]).includes(input.mode)) return { ok: false, code: "err_unknown" };
    if (!Number.isFinite(input.feeThb) || input.feeThb < 0 || input.feeThb > 100000) return { ok: false, code: "err_expert_fee" };
    if (!Number.isFinite(input.commissionPct) || input.commissionPct < 0 || input.commissionPct > 60) return { ok: false, code: "err_expert_fee" };
    const spec = [...new Set((input.specialties ?? []).filter((x) => (SPECIALTIES as readonly string[]).includes(x)))].slice(0, 8);
    const up = await supabaseAdmin().from("experts").update({ headline, bio, specialties: spec, fee_thb: input.feeThb, mode: input.mode, commission_pct: input.commissionPct }).eq("user_id", userId).select("user_id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_expert_notfound" };
    await audit({ by: staff.id, role: "staff", action: "expert.admin_edit", entity: "experts", entityId: userId, detail: { feeThb: input.feeThb, commissionPct: input.commissionPct, mode: input.mode } });
    revalidatePath("/admin/experts"); revalidatePath("/experts"); revalidatePath(`/experts/${userId}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** เปลี่ยนสถานะซินแสจากสถานะใดก็ได้ (เช่น ระงับซินแสที่อนุมัติแล้ว / อนุมัติใหม่) — บทบาท expert ตามสถานะ */
export async function adminSetExpertStatusAction(userId: string, status: "approved" | "rejected"): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(userId) || (status !== "approved" && status !== "rejected")) return { ok: false, code: "err_unknown" };
    if (userId === staff.id) return { ok: false, code: "err_self_review" };
    const up = await supabaseAdmin().from("experts").update({ status, reviewed_by: staff.id, reviewed_at: new Date().toISOString() }).eq("user_id", userId).select("user_id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_expert_notfound" };
    if (!(await setGrantedRole(userId, "expert", status === "approved"))) throw new Error("expert_role_update_failed");
    await notifyUser(userId, { kind: status === "approved" ? "expert_approved" : "expert_rejected", href: "/expert", dedupeKey: `ex:${userId}:${status}:${Date.now()}` });
    await audit({ by: staff.id, role: "staff", action: status === "approved" ? "expert.approve" : "expert.reject", entity: "experts", entityId: userId, detail: { role: "expert", granted: status === "approved", via: "admin_set" } });
    revalidatePath("/admin/experts"); revalidatePath("/experts"); revalidatePath(`/experts/${userId}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}
