"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { setGrantedRole } from "@/lib/auth/grant";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needStaff, type Result } from "@/lib/engage/server";
import { notifyUser } from "@/lib/notify/server";
import { createPayout, getType, providerUser, settleAfterAccept, syncRepair, transition } from "@/lib/services/server";
import { isOrderStatus, isVisitFlow, parseOptions, payoutReady } from "@/lib/services/rules";

const rv = (id?: string) => { revalidatePath("/admin/services"); revalidatePath("/admin/services/providers"); revalidatePath("/provider"); revalidatePath("/my-services"); if (id) { revalidatePath(`/admin/services/${id}`); revalidatePath(`/my-services/${id}`); revalidatePath(`/provider/${id}`); } };

/** จับคู่ผู้ให้บริการกับใบงาน — ต้องอนุมัติแล้ว รับบริการนี้ ครอบคลุมจังหวัด (ถ้าระบุ) และมีใบอนุญาตที่ตรวจแล้วถ้าบริการนี้ต้องใช้ */
export async function matchOrderAction(orderId: string, providerId: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(orderId) || !isUuid(providerId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: o } = await admin.from("service_orders").select("id, customer_id, service_code, province, status, title").eq("id", orderId).maybeSingle();
    const { data: p } = await admin.from("service_providers").select("id, owner_user, status, provinces, service_codes").eq("id", providerId).maybeSingle();
    if (!o || !p) return { ok: false, code: "err_svc_notfound" };
    if (!["requested", "matched"].includes(o.status)) return { ok: false, code: "err_svc_state" };
    if (p.status !== "approved" || !(p.service_codes ?? []).includes(o.service_code)) return { ok: false, code: "err_svc_provider_unfit" };
    if (o.province && (p.provinces ?? []).length && !(p.provinces ?? []).includes(o.province)) return { ok: false, code: "err_svc_provider_unfit" };
    if (p.owner_user === o.customer_id) return { ok: false, code: "err_self_review" };
    const type = await getType(o.service_code);
    if (type?.requires_license) {
      const { data: lic } = await admin.from("provider_credentials").select("id, expires_on").eq("provider_id", p.id).eq("kind", "license").eq("status", "verified");
      const today = new Date().toISOString().slice(0, 10);
      if (!(lic ?? []).some((c) => !c.expires_on || c.expires_on >= today)) return { ok: false, code: "err_svc_license_needed" };
    }
    const prev = o.status;
    const up = await admin.from("service_orders").update({ status: "matched", provider_id: p.id, matched_by: staff.id, matched_at: new Date().toISOString() }).eq("id", o.id).in("status", ["requested", "matched"]).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    await notifyUser(p.owner_user, { kind: "svc_matched", href: `/provider/${o.id}`, dedupeKey: `svcmt:${o.id}:${p.id}`, data: { title: o.title } });
    await notifyUser(o.customer_id, { kind: "svc_matched_customer", href: `/my-services/${o.id}`, dedupeKey: `svcmtc:${o.id}:${p.id}`, data: { title: o.title } });
    await audit({ by: staff.id, role: "staff", action: "service.match", entity: "service_orders", entityId: o.id, detail: { from: prev } });
    rv(o.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function reviewProviderAction(providerId: string, decision: "approved" | "rejected" | "suspended", note?: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(providerId) || !["approved", "rejected", "suspended"].includes(decision)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 300) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    if (decision !== "approved" && (!n || n.length < 3)) return { ok: false, code: "err_review_note" };
    const admin = supabaseAdmin();
    const { data: p } = await admin.from("service_providers").select("id, owner_user, status").eq("id", providerId).maybeSingle();
    if (!p) return { ok: false, code: "err_svc_notfound" };
    if (p.owner_user === staff.id) return { ok: false, code: "err_self_review" };
    if (decision === "approved") {
      const { count } = await admin.from("provider_credentials").select("id", { count: "exact", head: true }).eq("provider_id", p.id).eq("status", "verified").in("kind", ["id_card", "company_reg"]);
      if ((count ?? 0) < 1) return { ok: false, code: "err_svc_creds_needed" };
    }
    const up = await admin.from("service_providers").update({ status: decision, review_note: n, reviewed_by: staff.id, reviewed_at: new Date().toISOString() }).eq("id", p.id).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("provider_review_failed");
    if (!(await setGrantedRole(p.owner_user, "provider", decision === "approved"))) throw new Error("provider_role_update_failed");
    await notifyUser(p.owner_user, { kind: decision === "approved" ? "svc_provider_approved" : "svc_provider_rejected", href: "/provider", dedupeKey: `svcpr:${p.id}:${decision}:${Date.now() >> 18}`, data: {} });
    await audit({ by: staff.id, role: "staff", action: decision === "approved" ? "service.provider_approve" : "service.provider_reject", entity: "service_providers", entityId: p.id, detail: { decision } });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function reviewCredentialAction(credId: string, decision: "verified" | "rejected", note?: string, expiresOn?: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(credId) || !["verified", "rejected"].includes(decision)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 300) : null;
    if ((note && !n) || (decision === "rejected" && (!n || n.length < 3))) return { ok: false, code: "err_review_note" };
    const exp = expiresOn && /^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ? expiresOn : null;
    const admin = supabaseAdmin();
    const { data: c } = await admin.from("provider_credentials").select("id, provider_id, status").eq("id", credId).maybeSingle();
    if (!c) return { ok: false, code: "err_svc_notfound" };
    const { data: p } = await admin.from("service_providers").select("owner_user").eq("id", c.provider_id).maybeSingle();
    if (p?.owner_user === staff.id) return { ok: false, code: "err_self_review" };
    const up = await admin.from("provider_credentials").update({ status: decision, review_note: n, expires_on: exp, reviewed_by: staff.id, reviewed_at: new Date().toISOString() }).eq("id", credId).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("cred_review_failed");
    if (p) await notifyUser(p.owner_user, { kind: decision === "verified" ? "svc_cred_verified" : "svc_cred_rejected", href: "/provider/apply", dedupeKey: `svccr:${credId}:${decision}`, data: {} });
    await audit({ by: staff.id, role: "staff", action: "service.credential_review", entity: "provider_credentials", entityId: credId, detail: { decision } });
    rv();
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** งานที่ลูกค้าเงียบเกินกำหนด/แก้เกินรอบ: ผู้ประสานงานตัดสิน — "ยอมรับแทน" (บันทึกชื่อผู้ประสานงาน) หรือ "รออีกรอบ" */
export async function coordinatorDecisionAction(orderId: string, decision: "accept" | "wait", note?: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(orderId) || !["accept", "wait"].includes(decision)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 600) : null;
    if (decision === "accept" && (!n || n.length < 3)) return { ok: false, code: "err_review_note" };
    const admin = supabaseAdmin();
    const { data: o } = await admin.from("service_orders").select("id, customer_id, provider_id, status, needs_coordinator, warranty_days, title").eq("id", orderId).maybeSingle();
    if (!o || o.status !== "ready_for_inspection" || !o.needs_coordinator) return { ok: false, code: "err_svc_state" };
    if (decision === "wait") {
      await admin.from("service_orders").update({ needs_coordinator: false, ready_at: new Date().toISOString() }).eq("id", o.id).select("id");
    } else {
      const { data: full } = await admin.from("service_orders").select("id, provider_id, total_thb, fee_pct").eq("id", o.id).maybeSingle();
      if (full) await createPayout(full as never);
      await transition(o.id, ["ready_for_inspection"], "accepted", { accepted_at: new Date().toISOString(), accepted_name: "NSpace coordinator", accept_remarks: n, needs_coordinator: false });
      await settleAfterAccept(o.id);
      await notifyUser(o.customer_id, { kind: "svc_accepted_by_coordinator", href: `/my-services/${o.id}`, dedupeKey: `svcac:${o.id}`, data: { title: o.title } });
      const pu = await providerUser(o.provider_id);
      if (pu) await notifyUser(pu, { kind: "svc_accepted", href: `/provider/${o.id}`, dedupeKey: `svcacp:${o.id}`, data: { title: o.title } });
    }
    await audit({ by: staff.id, role: "staff", action: "service.coordinator_decision", entity: "service_orders", entityId: o.id, detail: { decision } });
    rv(o.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function resolveDisputeAction(disputeId: string, resolution: string, backTo: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(disputeId)) return { ok: false, code: "err_unknown" };
    const res = cleanText(resolution, 800);
    if (!res || res.length < 5) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: d } = await admin.from("service_disputes").select("id, order_id, status").eq("id", disputeId).maybeSingle();
    if (!d || d.status !== "open") return { ok: false, code: "err_svc_state" };
    const { data: o } = await admin.from("service_orders").select("id, customer_id, provider_id, status, title").eq("id", d.order_id).maybeSingle();
    if (!o || o.status !== "disputed" || !isOrderStatus(backTo)) return { ok: false, code: "err_svc_state" };
    await transition(o.id, ["disputed"], backTo, { disputed_from: null, ...(backTo === "cancelled" || backTo === "closed" ? { closed_at: new Date().toISOString(), cancelled_reason: backTo === "cancelled" ? res.slice(0, 300) : null } : {}) });
    const up = await admin.from("service_disputes").update({ status: "resolved", resolution: res, resolved_by: staff.id, resolved_at: new Date().toISOString() }).eq("id", d.id).eq("status", "open").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("dispute_resolve_failed");
    await notifyUser(o.customer_id, { kind: "svc_dispute_resolved", href: `/my-services/${o.id}`, dedupeKey: `svcdr:${d.id}`, data: { title: o.title } });
    const pu = await providerUser(o.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_dispute_resolved", href: `/provider/${o.id}`, dedupeKey: `svcdrp:${d.id}`, data: { title: o.title } });
    await audit({ by: staff.id, role: "staff", action: "service.dispute_resolve", entity: "service_disputes", entityId: d.id, detail: { back_to: backTo } });
    rv(o.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function staffCancelOrderAction(orderId: string, reason: string): Promise<Result> {
  try {
    const staff = await needStaff();
    const why = cleanText(reason, 300);
    if (!isUuid(orderId) || !why || why.length < 3) return { ok: false, code: "err_review_note" };
    const admin = supabaseAdmin();
    const { data: o } = await admin.from("service_orders").select("id, customer_id, provider_id, status, title").eq("id", orderId).maybeSingle();
    if (!o) return { ok: false, code: "err_svc_notfound" };
    await transition(o.id, [o.status], "cancelled", { cancelled_reason: why, closed_at: new Date().toISOString() });
    await admin.from("service_milestones").update({ status: "cancelled" }).eq("order_id", o.id).in("status", ["planned"]).select("id");
    await syncRepair(o.id, "open");
    await notifyUser(o.customer_id, { kind: "svc_cancelled", href: `/my-services/${o.id}`, dedupeKey: `svccxs:${o.id}`, data: { title: o.title } });
    const pu = await providerUser(o.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_cancelled", href: `/provider/${o.id}`, dedupeKey: `svccxsp:${o.id}`, data: { title: o.title } });
    await audit({ by: staff.id, role: "staff", action: "service.cancel_staff", entity: "service_orders", entityId: o.id, detail: { from: o.status } });
    rv(o.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export type TypePatch = {
  active: boolean; name_th: string; name_en: string; name_zh?: string; desc_th?: string; desc_en?: string; price_mode: string; base_price?: number | null;
  fee_pct: number; deposit_pct: number; progress_pct: number; handover_pct: number; retention_pct: number; warranty_days: number; min_photos: number; requires_license: boolean; visits: number; visit_every_days: number;
  audience: string; report_mode: string; recheck: boolean; options: unknown; unit_th?: string; unit_en?: string;
};
export async function saveServiceTypeAction(code: string, p: TypePatch): Promise<Result> {
  try {
    const me = await requireAdmin();
    if (!/^[a-z][a-z0-9_]{2,40}$/.test(String(code))) return { ok: false, code: "err_unknown" };
    const th = cleanText(p.name_th, 160), en = cleanText(p.name_en, 160);
    const zh = p.name_zh ? cleanText(p.name_zh, 160) : null, dth = p.desc_th ? cleanText(p.desc_th, 600) : null, den = p.desc_en ? cleanText(p.desc_en, 600) : null;
    if (!th || th.length < 2 || !en || en.length < 2 || (p.name_zh && !zh) || (p.desc_th && !dth) || (p.desc_en && !den)) return { ok: false, code: "err_message_invalid" };
    if (!["fixed", "per_sqm", "per_unit", "quote"].includes(p.price_mode) || !["public", "pilot"].includes(p.audience) || !["findings", "files", "both"].includes(p.report_mode)) return { ok: false, code: "err_unknown" };
    const rawOpts = Array.isArray(p.options) ? p.options : [];
    const opts = parseOptions(rawOpts);
    if (opts.length !== rawOpts.length) return { ok: false, code: "err_svc_options" };
    const uth = p.unit_th ? cleanText(p.unit_th, 30) : null, uen = p.unit_en ? cleanText(p.unit_en, 30) : null;
    if ((p.unit_th && !uth) || (p.unit_en && !uen) || (p.price_mode === "per_unit" && !uth)) return { ok: false, code: "err_svc_unit" };
    const nums = [p.fee_pct, p.deposit_pct, p.progress_pct, p.handover_pct, p.retention_pct].map(Number);
    if (!nums.every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || nums[0] > 60 || Math.abs(nums[1] + nums[2] + nums[3] + nums[4] - 100) > 1e-6) return { ok: false, code: "err_svc_split" };
    const wd = Math.round(Number(p.warranty_days)), mp = Math.round(Number(p.min_photos));
    if (!Number.isFinite(wd) || wd < 0 || wd > 1825 || !Number.isFinite(mp) || mp < 0 || mp > 20) return { ok: false, code: "err_svc_numbers" };
    const base = p.base_price == null || Number.isNaN(Number(p.base_price)) ? null : Math.round(Number(p.base_price) * 100) / 100;
    if (base != null && (base < 0 || base > 1e9)) return { ok: false, code: "err_svc_numbers" };
    const visits = Math.round(Number(p.visits)), every = Math.round(Number(p.visit_every_days));
    if (!Number.isFinite(visits) || visits < 1 || visits > 52 || !Number.isFinite(every) || every < 1 || every > 90) return { ok: false, code: "err_svc_numbers" };
    // เปิดบริการนัดเข้าทำได้ต่อเมื่อตั้งราคา (ไม่ตั้งราคาแทนแอดมิน) — ราคาตายตัวต้องมีค่า; บริการ referral ยังเปิดไม่ได้
    const { data: cur } = await supabaseAdmin().from("service_types").select("code, flow, checklist").eq("code", code).maybeSingle();
    if (!cur) return { ok: false, code: "err_svc_notfound" };
    // บริการแบบ "รายงาน" ต้องมีหัวข้อตรวจในแม่แบบก่อน (ผู้ตรวจต้องลงผลครบทุกหัวข้อ) — ที่ยังไม่มีแม่แบบ (เช่น ถ่ายภาพ/โดรน ประเมินราคา) ยังเปิดไม่ได้
    if (p.active && cur.flow === "report" && p.report_mode !== "files" && !(Array.isArray(cur.checklist) && cur.checklist.length > 0)) return { ok: false, code: "err_svc_activate_template" };
    if (p.active && cur.flow === "referral") {
      const { count } = await supabaseAdmin().from("referral_partners").select("id", { count: "exact", head: true }).eq("active", true).eq("kind", cur.code === "insurance_referral" ? "insurance" : "loan");
      if (!count) return { ok: false, code: "err_svc_activate_partner" };
    } else if (p.active && isVisitFlow(cur.flow) && (!["fixed", "per_sqm", "per_unit"].includes(p.price_mode) || !(base != null && base > 0))) return { ok: false, code: "err_svc_activate_price" };
    const up = await supabaseAdmin().from("service_types").update({
      visits, visit_every_days: every, audience: p.audience, report_mode: p.report_mode, recheck: Boolean(p.recheck), options: opts, unit_th: uth, unit_en: uen,
      active: Boolean(p.active), name_th: th, name_en: en, name_zh: zh, desc_th: dth, desc_en: den, price_mode: p.price_mode, base_price: base,
      fee_pct: nums[0], deposit_pct: nums[1], progress_pct: nums[2], handover_pct: nums[3], retention_pct: nums[4], warranty_days: wd, min_photos: mp, requires_license: Boolean(p.requires_license),
      updated_at: new Date().toISOString(), updated_by: me.id, is_demo: false,
    }).eq("code", code).select("code");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("type_update_failed");
    await audit({ by: me.id, role: "admin", action: "settings.service_type", entity: "service_types", entityId: null, detail: { code, active: Boolean(p.active) } });
    revalidatePath("/services"); revalidatePath("/admin/services/catalog");
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── จ่ายผู้ให้บริการ (12-E) ─────────────────────────
/** บันทึกว่าโอนให้ผู้ให้บริการแล้ว — ต้องรับมอบแล้ว + เก็บเงินจากลูกค้าครบยอดสุทธิ + ใส่เลขอ้างอิงการโอน; จ่ายแล้วแก้ไม่ได้ (ล็อกที่ DB) */
export async function markPayoutPaidAction(payoutId: string, reference: string, note?: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(payoutId)) return { ok: false, code: "err_unknown" };
    const ref = cleanText(reference, 120), nt = note ? cleanText(note, 300) : null;
    if (!ref || ref.length < 3 || (note && !nt)) return { ok: false, code: "err_payout_ref" };
    const admin = supabaseAdmin();
    const { data: p } = await admin.from("service_payouts").select("id, order_id, provider_id, net_thb, status").eq("id", payoutId).maybeSingle();
    if (!p) return { ok: false, code: "err_svc_notfound" };
    if (p.status !== "pending") return { ok: false, code: "err_svc_state" };
    const { data: o } = await admin.from("service_orders").select("id, title, status, provider_id").eq("id", p.order_id).maybeSingle();
    if (!o || !["accepted", "awaiting_retention", "warranty", "closed"].includes(o.status)) return { ok: false, code: "err_svc_state" };
    const { data: ms } = await admin.from("service_milestones").select("amount_thb").eq("order_id", o.id).eq("status", "paid");
    const collected = (ms ?? []).reduce((s, m) => s + Number(m.amount_thb), 0);
    if (!payoutReady(collected, Number(p.net_thb))) return { ok: false, code: "err_payout_uncollected" };
    const { data: prov } = await admin.from("service_providers").select("owner_user").eq("id", p.provider_id).maybeSingle();
    if (prov?.owner_user === staff.id) return { ok: false, code: "err_self_review" };
    const up = await admin.from("service_payouts").update({ status: "paid", reference: ref, note: nt, paid_by: staff.id, paid_at: new Date().toISOString() }).eq("id", p.id).eq("status", "pending").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    if (prov?.owner_user) await notifyUser(prov.owner_user, { kind: "svc_payout_paid", href: "/provider", dedupeKey: `svcpo:${p.id}`, data: { title: o.title } });
    await audit({ by: staff.id, role: "staff", action: "service.payout_paid", entity: "service_payouts", entityId: p.id, detail: { net: Number(p.net_thb), ref } });
    revalidatePath("/admin/services/payouts"); revalidatePath("/provider");
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ผู้ทดลอง (โหมด pilot) ─────────────────────────
export async function addPilotUserAction(email: string): Promise<Result> {
  try {
    const me = await requireAdmin();
    const e = String(email ?? "").trim().toLowerCase();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(e)) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const id = data.users.find((u) => (u.email ?? "").toLowerCase() === e)?.id;
    if (!id) return { ok: false, code: "err_pilot_user_notfound" };
    const up = await admin.from("service_pilot_users").upsert({ user_id: id, added_by: me.id }, { onConflict: "user_id" }).select("user_id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("pilot_failed");
    await audit({ by: me.id, role: "admin", action: "settings.pilot_add", entity: "service_pilot_users", entityId: id });
    revalidatePath("/admin/services/pilot");
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function removePilotUserAction(userId: string): Promise<Result> {
  try {
    const me = await requireAdmin();
    if (!isUuid(userId)) return { ok: false, code: "err_unknown" };
    const del = await supabaseAdmin().from("service_pilot_users").delete().eq("user_id", userId).select("user_id");
    if (del.error || del.data?.length !== 1) return { ok: false, code: "err_svc_notfound" };
    await audit({ by: me.id, role: "admin", action: "settings.pilot_remove", entity: "service_pilot_users", entityId: userId });
    revalidatePath("/admin/services/pilot");
    return { ok: true };
  } catch (e) { return fail(e); }
}
