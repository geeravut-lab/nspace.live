"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needUser, type Result } from "@/lib/engage/server";
import { featureEnabled } from "@/lib/flags/server";
import { getT } from "@/lib/i18n/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { buildContractBody } from "@/lib/services/contract";
import { parseOptions, contactsHidden, endDateOf, inspectionOutcome, isVisitFlow, visitPrice, maskContacts, MAX_REWORK_ROUNDS, parsePhases, parseRatings, platformFee, schedulePhases, type Split } from "@/lib/services/rules";
import { repairPrefill } from "@/lib/services/prefill";
import { canUseType, syncRepair, createMilestones, createPayout, dueMilestone, getType, settleAfterAccept, needOrder, notifyStaff, providerUser, recomputeProviderRating, sha256, todayBkk, transition, typeName } from "@/lib/services/server";

const revalidate = (id: string) => { revalidatePath(`/my-services/${id}`); revalidatePath(`/provider/${id}`); revalidatePath("/my-services"); revalidatePath("/provider"); revalidatePath("/admin/services"); };
const money = (n: number) => Math.round(n * 100) / 100;
const optNum = (v: unknown, max: number): number | null => {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
};

// ───────────────────────── ลูกค้า: ขอบริการ ─────────────────────────
export type NewOrderInput = { code: string; title: string; description?: string; address?: string; province?: string; areaSqm?: string; budgetMin?: string; budgetMax?: string; desiredDate?: string; listingId?: string; units?: string; optionCodes?: string[]; repairId?: string };
export async function createServiceOrderAction(input: NewOrderInput): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    if (!(await featureEnabled("services"))) return { ok: false, code: "err_svc_off" };
    const type = await getType(String(input.code));
    if (!type || !type.active || !(type.flow === "project" || isVisitFlow(type.flow)) || !(await canUseType(type, user.id))) return { ok: false, code: "err_svc_unavailable" };
    const title = cleanText(input.title, 140);
    const description = input.description ? cleanText(input.description, 2000) : null;
    const address = input.address ? cleanText(input.address, 240) : null;
    if (!title || title.length < 3 || (input.description && !description) || (input.address && !address)) return { ok: false, code: "err_message_invalid" };
    const province = input.province && /^[a-z_]{2,40}$/.test(input.province) ? input.province : null;
    const area = optNum(input.areaSqm, 9_999_999), bmin = optNum(input.budgetMin, 1e9), bmax = optNum(input.budgetMax, 1e9);
    if ([area, bmin, bmax].some((n) => Number.isNaN(n)) || (area != null && area <= 0) || (bmin != null && bmax != null && bmin > bmax)) return { ok: false, code: "err_svc_numbers" };
    const desired = input.desiredDate && /^\d{4}-\d{2}-\d{2}$/.test(input.desiredDate) && input.desiredDate >= todayBkk() ? input.desiredDate : null;
    if (input.desiredDate && !desired) return { ok: false, code: "err_svc_date" };
    // บริการนัดเข้าทำ: ราคาตายตัวตั้งแต่ตอนขอ (ราคา/พื้นที่) — ไม่มีราคา = ยังไม่เปิดให้ขอ
    let fixedTotal: number | null = null, chosenUnits: number | null = null, chosenOptions: ReturnType<typeof parseOptions> = [];
    if (isVisitFlow(type.flow)) {
      const units = optNum(input.units, 999_999);
      if (Number.isNaN(units)) return { ok: false, code: "err_svc_numbers" };
      const optionCodes = [...new Set((input.optionCodes ?? []).map(String))].slice(0, 12);
      fixedTotal = visitPrice(type, area, { units, optionCodes });
      if (fixedTotal == null) return { ok: false, code: type.price_mode === "per_sqm" && type.base_price ? "err_svc_need_area" : type.price_mode === "per_unit" && type.base_price ? "err_svc_need_units" : "err_svc_unavailable" };
      chosenUnits = type.price_mode === "per_unit" ? units : null;
      chosenOptions = parseOptions(type.options).filter((o) => optionCodes.includes(o.code));
    }
    const admin = supabaseAdmin();
    let listingId: string | null = null;
    if (input.listingId) {
      if (!isUuid(input.listingId)) return { ok: false, code: "err_listing_notfound" };
      const { data: l } = await admin.from("listings").select("id").eq("id", input.listingId).is("deleted_at", null).maybeSingle();
      listingId = l?.id ?? null;
    }
    let repairId: string | null = null;
    if (input.repairId) {
      if (type.code !== "handyman" || !(await repairPrefill(input.repairId, user.id))) return { ok: false, code: "err_svc_repair" };
      repairId = input.repairId;
    }
    const { count } = await admin.from("service_orders").select("id", { count: "exact", head: true }).eq("customer_id", user.id).in("status", ["requested", "matched", "survey", "quoted"]);
    if ((count ?? 0) >= 10) return { ok: false, code: "err_svc_too_many" };
    const ins = await admin.from("service_orders").insert({ customer_id: user.id, service_code: type.code, listing_id: listingId, title, description, address, province, area_sqm: area, budget_min: bmin, budget_max: bmax, desired_date: desired, total_thb: fixedTotal, units: chosenUnits, options: chosenOptions, repair_id: repairId }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("order_failed");
    const id = ins.data[0].id as string;
    if (repairId) await syncRepair(id, "in_progress");
    await notifyStaff("svc_new_request", `/admin/services/${id}`, `svcnew:${id}`, { title });
    await audit({ by: user.id, role: "customer", action: "service.request", entity: "service_orders", entityId: id, detail: { code: type.code } });
    await trackEvent("service_requested", user.id, type.code);
    revalidate(id);
    return { ok: true, id };
  } catch (e) { return fail(e); }
}

export async function cancelOrderAction(orderId: string, reason?: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    // นัดเข้าทำที่ผู้ให้บริการรับแล้วแต่ลูกค้ายังไม่ยืนยัน/ชำระ ยกเลิกได้ (ยืนยันแล้วต้องผ่านเจ้าหน้าที่)
    const open = ["requested", "matched", "survey", "quoted", ...(order.status === "awaiting_deposit" && !order.signed_at ? ["awaiting_deposit"] : [])];
    if (!open.includes(order.status)) return { ok: false, code: "err_svc_state" };
    const why = reason ? cleanText(reason, 300) : null;
    await transition(order.id, open, "cancelled", { cancelled_reason: why, closed_at: new Date().toISOString() });
    await supabaseAdmin().from("service_milestones").update({ status: "cancelled" }).eq("order_id", order.id).eq("status", "planned").select("id");
    await syncRepair(order.id, "open");
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_cancelled", href: `/provider/${order.id}`, dedupeKey: `svccx:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: "service.cancel", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function requestQuoteRevisionAction(orderId: string, note: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    const text = cleanText(note, 800);
    if (!text) return { ok: false, code: "err_message_invalid" };
    await transition(order.id, ["quoted"], "survey");
    const admin = supabaseAdmin();
    const m = maskContacts(text);
    await admin.from("service_comments").insert({ order_id: order.id, author_id: user.id, author_role: "customer", body: m.text, masked: m.masked }).select("id");
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_quote_revision", href: `/provider/${order.id}`, dedupeKey: `svcrev:${order.id}:${Date.now() >> 16}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: "service.quote_revision", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลูกค้าอนุมัติใบเสนอราคา + เซ็นสัญญา (พิมพ์ชื่อ) — เนื้อสัญญาล็อกด้วย SHA-256 · สร้างงวดเงินและแผนงาน · งวดมัดจำถึงกำหนดชำระทันที */
export async function acceptQuoteAction(orderId: string, quoteId: string, signedName: string): Promise<Result<{ paymentId: string | null }>> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (order.status !== "quoted" || !isUuid(quoteId)) return { ok: false, code: "err_svc_state" };
    const name = cleanText(signedName, 120);
    if (!name || name.length < 2) return { ok: false, code: "err_svc_sign_name" };
    const admin = supabaseAdmin();
    const { data: q } = await admin.from("service_quotes").select("id, order_id, provider_id, items, subtotal, duration_days, proposed_start, deposit_pct, progress_pct, handover_pct, retention_pct, phases, note, status").eq("id", quoteId).eq("order_id", order.id).maybeSingle();
    if (!q || q.status !== "submitted" || q.provider_id !== order.provider_id) return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type) return { ok: false, code: "err_svc_notfound" };
    const phases = parsePhases(q.phases);
    if (!phases || !q.proposed_start) return { ok: false, code: "err_svc_quote_invalid" };
    const split: Split = { deposit: Number(q.deposit_pct), progress: Number(q.progress_pct), handover: Number(q.handover_pct), retention: Number(q.retention_pct) };
    const total = money(Number(q.subtotal));
    const { t, lang } = await getT();
    const baht = (n: number) => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
    const start = String(q.proposed_start);
    const end = endDateOf(start, phases);
    const body = buildContractBody(t, { orderTitle: order.title, typeName: typeName(type, lang), address: order.address, items: q.items as never, total, split, startDate: start, endDate: end, durationDays: Number(q.duration_days), warrantyDays: type.warranty_days, phases, baht, note: q.note });
    const hash = sha256(body);
    const now = new Date().toISOString();

    // 1) งวดเงิน + แผนงาน (ล้มแล้วลบทิ้ง — ใบงานยังไม่ถูกล็อก)
    const cleanup = async () => { await admin.from("service_milestones").delete().eq("order_id", order.id); await admin.from("service_phases").delete().eq("order_id", order.id); };
    await cleanup();
    try {
      await createMilestones(order.id, total, split);
      const sch = schedulePhases(start, phases);
      const ph = await admin.from("service_phases").insert(sch.map((p, i) => ({ order_id: order.id, seq: i + 1, title: p.title, weight: p.weight, planned_start: p.planned_start, planned_end: p.planned_end }))).select("id");
      if (ph.error || ph.data?.length !== sch.length) throw ph.error ?? new Error("phases_failed");
      // 2) ล็อกใบงาน (เงื่อนไขสถานะเดิม = กันกดซ้ำ/แข่งกัน)
      await transition(order.id, ["quoted"], "awaiting_deposit", {
        total_thb: total, fee_pct: type.fee_pct, fee_thb: platformFee(total, type.fee_pct), deposit_pct: split.deposit, progress_pct: split.progress, handover_pct: split.handover, retention_pct: split.retention,
        warranty_days: type.warranty_days, min_photos: type.min_photos, contract_body: body, contract_sha256: hash, signed_name: name, signed_at: now, start_date: start, end_date: end,
      });
    } catch (e) { await cleanup(); throw e; }
    await admin.from("service_quotes").update({ status: "accepted" }).eq("id", q.id).select("id");
    await admin.from("service_quotes").update({ status: "superseded" }).eq("order_id", order.id).eq("status", "submitted").select("id");

    // 3) งวดมัดจำถึงกำหนด (ไม่มีมัดจำ → เริ่มนัดได้เลย)
    let paymentId: string | null = null;
    if (split.deposit > 0) paymentId = (await dueMilestone(order.id, 1))?.payment_id ?? null;
    else await transition(order.id, ["awaiting_deposit"], "scheduled");
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_quote_accepted", href: `/provider/${order.id}`, dedupeKey: `svcqa:${order.id}`, data: { title: order.title } });
    await notifyStaff("svc_quote_accepted", `/admin/services/${order.id}`, `svcqas:${order.id}`, { title: order.title });
    await audit({ by: user.id, role: "customer", action: "service.contract_sign", entity: "service_orders", entityId: order.id, detail: { total, sha: hash.slice(0, 16) } });
    await trackEvent("service_contract_signed", user.id, order.service_code);
    revalidate(order.id);
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

// ───────────────────────── แชต/คอมเมนต์ (ซ่อนช่องทางติดต่อก่อนเซ็นสัญญา) ─────────────────────────
export async function postCommentAction(orderId: string, body: string, opts?: { mediaId?: string; logId?: string }): Promise<Result<{ masked: boolean }>> {
  try {
    const { user, order, viewer } = await needOrder(orderId, ["customer", "provider", "staff"]);
    const text = cleanText(body, 1500);
    if (!text) return { ok: false, code: "err_message_invalid" };
    if (["closed", "cancelled"].includes(order.status) && viewer !== "staff") return { ok: false, code: "err_svc_state" };
    const m = viewer !== "staff" && contactsHidden(order.status) ? maskContacts(text) : { text, masked: false };
    const admin = supabaseAdmin();
    const mediaId = opts?.mediaId && isUuid(opts.mediaId) ? opts.mediaId : null;
    const logId = opts?.logId && isUuid(opts.logId) ? opts.logId : null;
    if (mediaId) { const { data } = await admin.from("service_media").select("id").eq("id", mediaId).eq("order_id", order.id).maybeSingle(); if (!data) return { ok: false, code: "err_svc_notfound" }; }
    if (logId) { const { data } = await admin.from("service_logs").select("id").eq("id", logId).eq("order_id", order.id).maybeSingle(); if (!data) return { ok: false, code: "err_svc_notfound" }; }
    const ins = await admin.from("service_comments").insert({ order_id: order.id, author_id: user.id, author_role: viewer, body: m.text, masked: m.masked, media_id: mediaId, log_id: logId }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("comment_failed");
    const window = Math.floor(Date.now() / 600_000);
    const targets: { id: string; href: string }[] = [];
    if (viewer !== "customer") targets.push({ id: order.customer_id, href: `/my-services/${order.id}` });
    const pu = await providerUser(order.provider_id);
    if (viewer !== "provider" && pu) targets.push({ id: pu, href: `/provider/${order.id}` });
    for (const tg of targets) await notifyUser(tg.id, { kind: "svc_comment", href: tg.href, dedupeKey: `svccm:${order.id}:${viewer}:${window}`, data: { title: order.title } });
    revalidate(order.id);
    return { ok: true, masked: m.masked };
  } catch (e) { return fail(e); }
}

// ───────────────────────── งานเพิ่ม-ลด ─────────────────────────
export async function decideChangeAction(changeId: string, approve: boolean): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(changeId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: ch } = await admin.from("service_changes").select("id, order_id, title, amount_thb, days_delta, status").eq("id", changeId).maybeSingle();
    if (!ch) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(ch.order_id, ["customer"]);
    if (ch.status !== "proposed") return { ok: false, code: "err_svc_state" };
    const up = await admin.from("service_changes").update({ status: approve ? "approved" : "rejected", decided_at: new Date().toISOString() }).eq("id", ch.id).eq("status", "proposed").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    if (approve) {
      try {
        const { applyChange } = await import("@/lib/services/change");
        await applyChange(order, { id: ch.id, amount: Number(ch.amount_thb), days: Number(ch.days_delta), title: ch.title });
      } catch (e) {
        await admin.from("service_changes").update({ status: "proposed", decided_at: null }).eq("id", ch.id).select("id"); // ทำผลไม่สำเร็จ → กลับเป็นรอลูกค้าตัดสิน
        throw e;
      }
    }
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_change_decided", href: `/provider/${order.id}`, dedupeKey: `svcchd:${ch.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: approve ? "service.change_approve" : "service.change_reject", entity: "service_changes", entityId: ch.id, detail: { amount: Number(ch.amount_thb), days: Number(ch.days_delta) } });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ตรวจรับ ─────────────────────────
export async function setInspectionItemAction(itemId: string, status: "pass" | "fail" | "pending", note?: string): Promise<Result> {
  try {
    if (!isUuid(itemId) || !["pass", "fail", "pending"].includes(status)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: it } = await admin.from("service_inspection_items").select("id, order_id, inspection_id, status").eq("id", itemId).maybeSingle();
    if (!it) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(it.order_id, ["customer"]);
    const { data: insp } = await admin.from("service_inspections").select("id, status").eq("id", it.inspection_id).maybeSingle();
    if (!insp || insp.status !== "open" || order.status !== "ready_for_inspection") return { ok: false, code: "err_svc_state" };
    const n = note ? cleanText(note, 600) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    const up = await admin.from("service_inspection_items").update({ status, note: n }).eq("id", itemId).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("item_failed");
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function addInspectionItemAction(inspectionId: string, title: string): Promise<Result> {
  try {
    if (!isUuid(inspectionId)) return { ok: false, code: "err_unknown" };
    const t = cleanText(title, 200);
    if (!t) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: insp } = await admin.from("service_inspections").select("id, order_id, status").eq("id", inspectionId).maybeSingle();
    if (!insp) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(insp.order_id, ["customer"]);
    if (insp.status !== "open" || order.status !== "ready_for_inspection") return { ok: false, code: "err_svc_state" };
    const { data: last } = await admin.from("service_inspection_items").select("seq").eq("inspection_id", inspectionId).order("seq", { ascending: false }).limit(1);
    const { count } = await admin.from("service_inspection_items").select("id", { count: "exact", head: true }).eq("inspection_id", inspectionId);
    if ((count ?? 0) >= 60) return { ok: false, code: "err_svc_too_many" };
    const ins = await admin.from("service_inspection_items").insert({ inspection_id: inspectionId, order_id: order.id, seq: (last?.[0]?.seq ?? 0) + 1, title: t, custom: true }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("item_failed");
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลูกค้ายอมรับ "โดยมีหมายเหตุ" ข้อที่ไม่ผ่าน (waive) — ต้องระบุหมายเหตุ */
export async function waiveItemAction(itemId: string, note: string): Promise<Result> {
  try {
    if (!isUuid(itemId)) return { ok: false, code: "err_unknown" };
    const n = cleanText(note, 600);
    if (!n) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: it } = await admin.from("service_inspection_items").select("id, order_id, inspection_id, status").eq("id", itemId).maybeSingle();
    if (!it) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(it.order_id, ["customer"]);
    const { data: insp } = await admin.from("service_inspections").select("status").eq("id", it.inspection_id).maybeSingle();
    if (insp?.status !== "open" || order.status !== "ready_for_inspection" || it.status !== "fail") return { ok: false, code: "err_svc_state" };
    const up = await admin.from("service_inspection_items").update({ status: "waived", note: n }).eq("id", itemId).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("item_failed");
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function submitInspectionAction(inspectionId: string): Promise<Result<{ outcome: "has_fail" | "passed" }>> {
  try {
    if (!isUuid(inspectionId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: insp } = await admin.from("service_inspections").select("id, order_id, round, status").eq("id", inspectionId).maybeSingle();
    if (!insp) return { ok: false, code: "err_svc_notfound" };
    const { user, order } = await needOrder(insp.order_id, ["customer"]);
    if (insp.status !== "open" || order.status !== "ready_for_inspection") return { ok: false, code: "err_svc_state" };
    const { data: items } = await admin.from("service_inspection_items").select("id, title, status, note").eq("inspection_id", inspectionId).order("seq");
    const outcome = inspectionOutcome(items ?? []);
    if (outcome === "incomplete") return { ok: false, code: "err_svc_inspect_incomplete" };
    const now = new Date().toISOString();
    const lock = await admin.from("service_inspections").update({ status: outcome === "passed" ? "passed" : "submitted", submitted_at: now }).eq("id", inspectionId).eq("status", "open").select("id");
    if (lock.error || lock.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    const pu = await providerUser(order.provider_id);
    if (outcome === "passed") {
      // ข้อที่เคยถูกแจ้งแก้และตรวจผ่านแล้ว → ปิดงานแก้
      const titles = (items ?? []).filter((i) => i.status === "pass" || i.status === "waived").map((i) => i.title);
      if (titles.length) await admin.from("service_defects").update({ status: "verified", verified_at: now }).eq("order_id", order.id).eq("status", "fixed").in("title", titles).select("id");
      if (pu) await notifyUser(pu, { kind: "svc_inspection_passed", href: `/provider/${order.id}`, dedupeKey: `svcip:${inspectionId}`, data: { title: order.title } });
    } else {
      const due = new Date(Date.now() + 7 * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
      const fails = (items ?? []).filter((i) => i.status === "fail");
      const titles = (items ?? []).filter((i) => i.status === "pass").map((i) => i.title);
      if (titles.length) await admin.from("service_defects").update({ status: "verified", verified_at: now }).eq("order_id", order.id).eq("status", "fixed").in("title", titles).select("id");
      const ins = await admin.from("service_defects").insert(fails.map((f) => ({ order_id: order.id, item_id: f.id, round: insp.round, title: f.title, detail: f.note, due_on: due }))).select("id");
      if (ins.error || ins.data?.length !== fails.length) throw ins.error ?? new Error("defects_failed");
      await transition(order.id, ["ready_for_inspection"], "rework");
      if (pu) await notifyUser(pu, { kind: "svc_rework", href: `/provider/${order.id}`, dedupeKey: `svcrw:${inspectionId}`, data: { title: order.title } });
      if (insp.round > MAX_REWORK_ROUNDS) {
        await admin.from("service_orders").update({ needs_coordinator: true }).eq("id", order.id).select("id");
        await notifyStaff("svc_escalated", `/admin/services/${order.id}`, `svcesc:${order.id}:${insp.round}`, { title: order.title });
      }
    }
    await audit({ by: user.id, role: "customer", action: "service.inspection_submit", entity: "service_orders", entityId: order.id, detail: { round: insp.round, outcome } });
    revalidate(order.id);
    return { ok: true, outcome: outcome === "passed" ? "passed" : "has_fail" };
  } catch (e) { return fail(e); }
}

/** ลงนามรับมอบงาน (หลังรอบตรวจผ่าน/ยอมรับโดยมีหมายเหตุ) → งวดเงินประกันผลงานถึงกำหนด → ช่วงประกัน */
export async function acceptWorkAction(orderId: string, signedName: string, remarks?: string): Promise<Result<{ paymentId: string | null }>> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (order.status !== "ready_for_inspection") return { ok: false, code: "err_svc_state" };
    const name = cleanText(signedName, 120);
    if (!name || name.length < 2) return { ok: false, code: "err_svc_sign_name" };
    const rem = remarks ? cleanText(remarks, 1000) : null;
    if (remarks && !rem) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: insp } = await admin.from("service_inspections").select("id, status").eq("order_id", order.id).order("round", { ascending: false }).limit(1);
    if (insp?.[0]?.status !== "passed") return { ok: false, code: "err_svc_inspect_incomplete" };
    const { count: open } = await admin.from("service_defects").select("id", { count: "exact", head: true }).eq("order_id", order.id).in("status", ["open", "fixed"]);
    if ((open ?? 0) > 0) return { ok: false, code: "err_svc_defects_open" };
    await createPayout(order);
    await transition(order.id, ["ready_for_inspection"], "accepted", { accepted_at: new Date().toISOString(), accepted_name: name, accept_remarks: rem });
    const { paymentId } = await settleAfterAccept(order.id);
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_accepted", href: `/provider/${order.id}`, dedupeKey: `svcacc:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: "service.accept", entity: "service_orders", entityId: order.id });
    await trackEvent("service_accepted", user.id, order.service_code);
    revalidate(order.id);
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ประกัน · รีวิว · ข้อพิพาท ─────────────────────────
export async function openWarrantyClaimAction(orderId: string, title: string, detail?: string): Promise<Result<{ id: string }>> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (order.status !== "warranty" || !order.warranty_until || order.warranty_until < todayBkk()) return { ok: false, code: "err_svc_warranty_over" };
    const tt = cleanText(title, 140), dd = detail ? cleanText(detail, 1000) : null;
    if (!tt || tt.length < 3 || (detail && !dd)) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("service_warranty_claims").select("id", { count: "exact", head: true }).eq("order_id", order.id).in("status", ["open", "in_progress"]);
    if ((count ?? 0) >= 5) return { ok: false, code: "err_svc_too_many" };
    const ins = await admin.from("service_warranty_claims").insert({ order_id: order.id, opened_by: user.id, title: tt, detail: dd }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("claim_failed");
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_warranty_claim", href: `/provider/${order.id}`, dedupeKey: `svcwc:${ins.data[0].id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: "service.warranty_claim", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true, id: ins.data[0].id as string };
  } catch (e) { return fail(e); }
}

export async function submitReviewAction(orderId: string, ratings: unknown, comment?: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (!["accepted", "awaiting_retention", "warranty", "closed"].includes(order.status) || !order.provider_id) return { ok: false, code: "err_svc_state" };
    const r = parseRatings(ratings);
    if (!r) return { ok: false, code: "err_svc_ratings" };
    const c = comment ? cleanText(comment, 800) : null;
    if (comment && !c) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const ins = await admin.from("service_reviews").insert({ order_id: order.id, customer_id: user.id, provider_id: order.provider_id, ratings: r.ratings, rating: Math.max(1, Math.min(5, Math.round(r.avg))), comment: c }).select("id");
    if (ins.error?.code === "23505") return { ok: false, code: "err_svc_review_exists" };
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("review_failed");
    await recomputeProviderRating(order.provider_id);
    await trackEvent("review_posted", user.id, "service");
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** เปิดข้อพิพาท (ลูกค้า/ผู้ให้บริการ) — เจ้าหน้าที่ไกล่เกลี่ย; ใบงานพักสถานะเป็น "disputed" แล้วกลับสถานะเดิมเมื่อตัดสิน */
export async function openDisputeAction(orderId: string, reason: string): Promise<Result> {
  try {
    const { user, order, viewer } = await needOrder(orderId, ["customer", "provider"]);
    const why = cleanText(reason, 1000);
    if (!why || why.length < 5) return { ok: false, code: "err_message_invalid" };
    const from = order.status;
    if (!["in_progress", "ready_for_inspection", "rework", "warranty"].includes(from)) return { ok: false, code: "err_svc_state" };
    const admin = supabaseAdmin();
    await transition(order.id, [from], "disputed", { disputed_from: from });
    const ins = await admin.from("service_disputes").insert({ order_id: order.id, opened_by: user.id, reason: why, from_status: from }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("dispute_failed");
    await notifyStaff("svc_dispute", `/admin/services/${order.id}`, `svcdp:${ins.data[0].id}`, { title: order.title });
    const other = viewer === "customer" ? await providerUser(order.provider_id) : order.customer_id;
    if (other) await notifyUser(other, { kind: "svc_dispute", href: viewer === "customer" ? `/provider/${order.id}` : `/my-services/${order.id}`, dedupeKey: `svcdpo:${ins.data[0].id}`, data: { title: order.title } });
    await audit({ by: user.id, role: viewer === "customer" ? "customer" : "agent", action: "service.dispute_open", entity: "service_orders", entityId: order.id, detail: { from } });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}
