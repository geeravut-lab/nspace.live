"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, type Result } from "@/lib/engage/server";
import { getT } from "@/lib/i18n/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { buildVisitContractBody } from "@/lib/services/contract";
import { endDateOf, hasReport, needsSummary, usesFiles, isSeverity, isVisitFlow, parseChecklist, platformFee, repairRange, reportCoverage, reportScore, schedulePhases, visitPlan } from "@/lib/services/rules";
import { deliverableLinkOk, MIME_BY_EXT, sniffDeliverable } from "@/lib/services/deliverables";
import { createMilestones, createPayout, dueMilestone, getType, needOrder, providerUser, settleAfterAccept, sha256, todayBkk, transition, typeName } from "@/lib/services/server";

const rv = (id: string) => { revalidatePath(`/my-services/${id}`); revalidatePath(`/provider/${id}`); revalidatePath("/my-services"); revalidatePath("/provider"); revalidatePath("/admin/services"); revalidatePath(`/admin/services/${id}`); };
const money = (n: number) => Math.round(n * 100) / 100;

// ───────────────────────── ผู้ให้บริการรับนัด (ราคาตายตัว) ─────────────────────────
/** รับงานนัดเข้าทำ: เลือกวันเริ่ม → สร้างแผนรอบเข้าทำ + งวดเงินเต็มจำนวน → ลูกค้ายืนยัน/ชำระ */
export async function acceptVisitJobAction(orderId: string, startDate: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "matched") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type || !isVisitFlow(type.flow) || !(Number(order.total_thb) > 0)) return { ok: false, code: "err_svc_state" };
    const today = todayBkk();
    const limit = new Date(Date.now() + 90 * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < today || startDate > limit) return { ok: false, code: "err_svc_date" };
    const { t } = await getT();
    const plan = visitPlan(type.flow, { visits: type.visits, every: type.visit_every_days }, { once: t.s12_vplan_once, survey: t.s12_vplan_survey, report: t.s12_vplan_report, visit: (n) => `${t.s12_vplan_visit} ${n}` });
    const total = money(Number(order.total_thb));
    const admin = supabaseAdmin();
    const cleanup = async () => { await admin.from("service_milestones").delete().eq("order_id", order.id); await admin.from("service_phases").delete().eq("order_id", order.id); };
    await cleanup();
    try {
      await createMilestones(order.id, total, { deposit: 100, progress: 0, handover: 0, retention: 0 });
      const sch = schedulePhases(startDate, plan);
      const ph = await admin.from("service_phases").insert(sch.map((p, i) => ({ order_id: order.id, seq: i + 1, title: p.title, weight: p.weight, planned_start: p.planned_start, planned_end: p.planned_end }))).select("id");
      if (ph.error || ph.data?.length !== sch.length) throw ph.error ?? new Error("phases_failed");
      await transition(order.id, ["matched"], "awaiting_deposit", {
        fee_pct: type.fee_pct, fee_thb: platformFee(total, type.fee_pct), deposit_pct: 100, progress_pct: 0, handover_pct: 0, retention_pct: 0,
        warranty_days: type.warranty_days, min_photos: type.min_photos, start_date: startDate, end_date: endDateOf(startDate, plan),
      });
    } catch (e) { await cleanup(); throw e; }
    await notifyUser(order.customer_id, { kind: "svc_visit_accepted", href: `/my-services/${order.id}`, dedupeKey: `svcva:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.visit_accept", entity: "service_orders", entityId: order.id, detail: { start: startDate, total } });
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ลูกค้ายืนยันการจอง (เซ็นสัญญา) → ชำระเต็มจำนวน ─────────────────────────
export async function confirmVisitBookingAction(orderId: string, signedName: string): Promise<Result<{ paymentId: string | null }>> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (order.status !== "awaiting_deposit") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type || !isVisitFlow(type.flow) || !order.start_date || !order.end_date) return { ok: false, code: "err_svc_state" };
    const name = cleanText(signedName, 120);
    if (!name || name.length < 2) return { ok: false, code: "err_svc_sign_name" };
    const admin = supabaseAdmin();
    if (!order.signed_at) {
      const { t, lang } = await getT();
      const { data: phs } = await admin.from("service_phases").select("title, weight").eq("order_id", order.id).order("seq");
      const baht = (n: number) => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
      const body = buildVisitContractBody(t, { orderTitle: order.title, typeName: typeName(type, lang), address: order.address, total: money(Number(order.total_thb)), startDate: order.start_date, endDate: order.end_date, warrantyDays: Number(order.warranty_days ?? 0), phases: (phs ?? []) as { title: string; weight: number }[], baht, reportBased: hasReport(type) });
      const sign = await admin.from("service_orders").update({ contract_body: body, contract_sha256: sha256(body), signed_name: name, signed_at: new Date().toISOString() }).eq("id", order.id).eq("status", "awaiting_deposit").is("signed_at", null).select("id");
      if (sign.error || sign.data?.length !== 1) return { ok: false, code: "err_svc_state" };
      await audit({ by: user.id, role: "customer", action: "service.contract_sign", entity: "service_orders", entityId: order.id, detail: { total: Number(order.total_thb), visit: true } });
      await trackEvent("service_contract_signed", user.id, order.service_code);
    }
    // ถึงกำหนดชำระ (ซ้ำได้: ถ้างวดถึงกำหนดแล้วจะคืน payment เดิม)
    let paymentId: string | null = (await dueMilestone(order.id, 1))?.payment_id ?? null;
    if (!paymentId) { const { data: m } = await admin.from("service_milestones").select("payment_id").eq("order_id", order.id).eq("seq", 1).maybeSingle(); paymentId = (m?.payment_id as string | null) ?? null; }
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_visit_confirmed", href: `/provider/${order.id}`, dedupeKey: `svcvc:${order.id}`, data: { title: order.title } });
    rv(order.id);
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

// ───────────────────────── รายงานตรวจ: ข้อพบ ─────────────────────────
export type FindingInput = { section: string; severity: string; title: string; detail?: string; costMin?: string; costMax?: string };
const optMoney = (v: unknown): number | null | undefined => {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? money(n) : undefined;
};

export async function addFindingAction(orderId: string, input: FindingInput): Promise<Result<{ id: string }>> {
  try {
    const { order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "in_progress") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type || !hasReport(type)) return { ok: false, code: "err_svc_state" };
    if (!isSeverity(input.severity)) return { ok: false, code: "err_unknown" };
    // หัวข้อต้องเป็นหัวข้อของแม่แบบ (รับทั้งชื่อไทย/อังกฤษ เก็บเป็นชื่อไทย)
    const rows = parseChecklist(type.checklist);
    let section = cleanText(input.section, 120);
    if (!section) return { ok: false, code: "err_message_invalid" };
    if (rows.length) {
      const hit = rows.find((r) => r.th === section || r.en === section);
      if (!hit) return { ok: false, code: "err_svc_section" };
      section = hit.th;
    }
    const title = cleanText(input.title, 160), detail = input.detail ? cleanText(input.detail, 1000) : null;
    if (!title || title.length < 3 || (input.detail && !detail)) return { ok: false, code: "err_message_invalid" };
    const lo = optMoney(input.costMin), hi = optMoney(input.costMax);
    if (lo === undefined || hi === undefined || (lo != null && hi != null && hi < lo)) return { ok: false, code: "err_svc_numbers" };
    const admin = supabaseAdmin();
    const { data: last } = await admin.from("service_findings").select("seq").eq("order_id", order.id).order("seq", { ascending: false }).limit(1);
    const { count } = await admin.from("service_findings").select("id", { count: "exact", head: true }).eq("order_id", order.id);
    if ((count ?? 0) >= 120) return { ok: false, code: "err_svc_too_many" };
    const sev = input.severity;
    const ins = await admin.from("service_findings").insert({ order_id: order.id, seq: (last?.[0]?.seq ?? 0) + 1, section, severity: sev, title, detail, cost_min: sev === "ok" ? null : lo, cost_max: sev === "ok" ? null : hi }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("finding_failed");
    rv(order.id);
    return { ok: true, id: ins.data[0].id as string };
  } catch (e) { return fail(e); }
}

export async function deleteFindingAction(findingId: string): Promise<Result> {
  try {
    if (!isUuid(findingId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: f } = await admin.from("service_findings").select("id, order_id").eq("id", findingId).maybeSingle();
    if (!f) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(f.order_id, ["provider"]);
    if (order.status !== "in_progress") return { ok: false, code: "err_svc_state" };
    const { data: media } = await admin.from("service_media").select("id, storage_path").eq("order_id", order.id).eq("kind", "finding").eq("ref_id", findingId);
    const del = await admin.from("service_findings").delete().eq("id", findingId).select("id");
    if (del.error || del.data?.length !== 1) throw del.error ?? new Error("finding_delete_failed");
    if (media?.length) {
      await admin.from("service_media").delete().in("id", media.map((m) => m.id as string)).select("id");
      await admin.storage.from("service-media").remove(media.map((m) => m.storage_path as string));
    }
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ส่งมอบ ─────────────────────────
/** ส่งมอบงาน/รายงาน: ทุกรอบเข้าทำเสร็จ (100%) · ถ้ามีรายงานตรวจ ต้องลงผลครบทุกหัวข้อ + สรุป → คะแนน/ช่วงค่าซ่อมคำนวณที่ server */
export async function deliverVisitAction(orderId: string, summary?: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "in_progress") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type || !isVisitFlow(type.flow)) return { ok: false, code: "err_svc_state" };
    const admin = supabaseAdmin();
    const { data: phs } = await admin.from("service_phases").select("status").eq("order_id", order.id);
    if (order.progress < 100 || !(phs ?? []).length || (phs ?? []).some((p) => p.status !== "done")) return { ok: false, code: "err_svc_not_complete" };
    let report: { summary: string; score: number | null; repair_min: number; repair_max: number } | null = null;
    if (needsSummary(type)) {
      const text = summary ? cleanText(summary, 2000) : null;
      if (!text || text.length < 10) return { ok: false, code: "err_svc_report_summary" };
      let score: number | null = null, lo = 0, hi = 0;
      if (hasReport(type)) {
        const { data: fs } = await admin.from("service_findings").select("section, severity, cost_min, cost_max").eq("order_id", order.id);
        const rows = (fs ?? []).map((f) => ({ section: f.section as string, severity: f.severity as string, cost_min: f.cost_min == null ? null : Number(f.cost_min), cost_max: f.cost_max == null ? null : Number(f.cost_max) }));
        if (!rows.length) return { ok: false, code: "err_svc_report_empty" };
        const sections = parseChecklist(type.checklist).map((c) => c.th);
        if (reportCoverage(sections, rows).length) return { ok: false, code: "err_svc_report_incomplete" };
        const rr = repairRange(rows);
        score = reportScore(rows); lo = rr.min; hi = rr.max;
      }
      if (usesFiles(type)) {
        const { count } = await admin.from("service_deliverables").select("id", { count: "exact", head: true }).eq("order_id", order.id);
        if (!count) return { ok: false, code: "err_svc_deliverable_empty" };
      }
      report = { summary: text, score, repair_min: lo, repair_max: hi };
      const up = await admin.from("service_reports").upsert({ order_id: order.id, created_by: user.id, ...report, updated_at: new Date().toISOString() }, { onConflict: "order_id" }).select("order_id");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("report_failed");
    }
    await transition(order.id, ["in_progress"], "ready_for_inspection", { ready_at: new Date().toISOString() });
    await notifyUser(order.customer_id, { kind: "svc_visit_ready", href: `/my-services/${order.id}`, dedupeKey: `svcvr:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.visit_deliver", entity: "service_orders", entityId: order.id, detail: report?.score != null ? { score: report.score } : {} });
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลูกค้ายืนยันรับมอบ (นัดเข้าทำ): ลงชื่อ → สร้างรายการจ่ายผู้ให้บริการ → เข้าประกัน/ปิดงาน */
export async function confirmDeliveryAction(orderId: string, signedName: string, remarks?: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["customer"]);
    if (order.status !== "ready_for_inspection") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type || !isVisitFlow(type.flow)) return { ok: false, code: "err_svc_state" };
    const name = cleanText(signedName, 120);
    if (!name || name.length < 2) return { ok: false, code: "err_svc_sign_name" };
    const rem = remarks ? cleanText(remarks, 1000) : null;
    if (remarks && !rem) return { ok: false, code: "err_message_invalid" };
    await createPayout(order);
    await transition(order.id, ["ready_for_inspection"], "accepted", { accepted_at: new Date().toISOString(), accepted_name: name, accept_remarks: rem });
    await settleAfterAccept(order.id);
    const pu = await providerUser(order.provider_id);
    if (pu) await notifyUser(pu, { kind: "svc_accepted", href: `/provider/${order.id}`, dedupeKey: `svcacc:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "customer", action: "service.accept", entity: "service_orders", entityId: order.id, detail: { visit: true } });
    await trackEvent("service_accepted", user.id, order.service_code);
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ไฟล์ส่งมอบ (12-F2) ─────────────────────────
const MAX_FILE = 25 * 1024 * 1024, MAX_DELIVERABLES = 60;

async function needDeliverOrder(orderId: string) {
  const a = await needOrder(orderId, ["provider"]);
  const type = await getType(a.order.service_code);
  if (a.order.status !== "in_progress" || !type || !usesFiles(type)) throw new Error("err_svc_state");
  return { ...a, type };
}

/** ขั้น 1: ขอที่อัปโหลดตรงเข้าที่เก็บไฟล์ (ข้ามขีดจำกัดขนาดคำขอของ serverless) — ชื่อไฟล์สร้างฝั่ง server */
export async function requestDeliverableUploadAction(orderId: string, filename: string, size: number): Promise<Result<{ path: string; token: string }>> {
  try {
    const { order } = await needDeliverOrder(orderId);
    const ext = String(filename).split(".").pop()?.toLowerCase() ?? "";
    if (!MIME_BY_EXT[ext]) return { ok: false, code: "err_deliverable_type" };
    if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE) return { ok: false, code: "err_deliverable_big" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("service_deliverables").select("id", { count: "exact", head: true }).eq("order_id", order.id);
    if ((count ?? 0) >= MAX_DELIVERABLES) return { ok: false, code: "err_svc_too_many" };
    const path = `${order.id}/${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
    const up = await admin.storage.from("service-deliverables").createSignedUploadUrl(path);
    if (up.error || !up.data?.token) throw up.error ?? new Error("signed_upload_failed");
    return { ok: true, path, token: up.data.token };
  } catch (e) { return fail(e); }
}
/** ขั้น 2: ยืนยันไฟล์ที่อัปโหลดแล้ว — ตรวจไบต์จริง ไม่ผ่านลบทิ้ง */
export async function registerDeliverableAction(orderId: string, path: string, label?: string): Promise<Result> {
  try {
    const { user, order } = await needDeliverOrder(orderId);
    if (typeof path !== "string" || !path.startsWith(`${order.id}/`) || path.includes("..") || path.split("/").length !== 2) return { ok: false, code: "err_unknown" };
    const lab = label ? cleanText(label, 160) : null;
    if (label && !lab) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const dl = await admin.storage.from("service-deliverables").download(path);
    if (dl.error || !dl.data) return { ok: false, code: "err_deliverable_missing" };
    const bytes = Buffer.from(await dl.data.arrayBuffer());
    const mime = sniffDeliverable(bytes, path.split(".").pop() ?? "");
    if (!mime || bytes.length > MAX_FILE) { await admin.storage.from("service-deliverables").remove([path]); return { ok: false, code: "err_deliverable_type" }; }
    const ins = await admin.from("service_deliverables").insert({ order_id: order.id, kind: "file", label: lab, storage_path: path, mime, size_bytes: bytes.length, uploaded_by: user.id }).select("id");
    if (ins.error || ins.data?.length !== 1) { await admin.storage.from("service-deliverables").remove([path]); throw ins.error ?? new Error("deliverable_failed"); }
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function addDeliverableLinkAction(orderId: string, url: string, label?: string): Promise<Result> {
  try {
    const { user, order } = await needDeliverOrder(orderId);
    const safe = deliverableLinkOk(String(url ?? ""));
    if (!safe) return { ok: false, code: "err_deliverable_link" };
    const lab = label ? cleanText(label, 160) : null;
    if (label && !lab) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("service_deliverables").select("id", { count: "exact", head: true }).eq("order_id", order.id);
    if ((count ?? 0) >= MAX_DELIVERABLES) return { ok: false, code: "err_svc_too_many" };
    const ins = await admin.from("service_deliverables").insert({ order_id: order.id, kind: "link", label: lab, url: safe, uploaded_by: user.id }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("deliverable_failed");
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function deleteDeliverableAction(id: string): Promise<Result> {
  try {
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: d } = await admin.from("service_deliverables").select("id, order_id, storage_path").eq("id", id).maybeSingle();
    if (!d) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needDeliverOrder(d.order_id);
    const del = await admin.from("service_deliverables").delete().eq("id", id).select("id");
    if (del.error || del.data?.length !== 1) throw del.error ?? new Error("deliverable_delete_failed");
    if (d.storage_path) await admin.storage.from("service-deliverables").remove([d.storage_path as string]);
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ตรวจซ้ำรายการแก้ (12-F3) ─────────────────────────
/** ผู้ตรวจบันทึกผลตรวจซ้ำรายข้อ (ช่วงประกัน/ติดตามของบริการที่มี recheck) — ข้อที่ "ปกติ" ไม่ต้องตรวจซ้ำ */
export async function recheckFindingAction(findingId: string, status: "fixed" | "not_fixed", note?: string): Promise<Result> {
  try {
    if (!isUuid(findingId) || !["fixed", "not_fixed"].includes(status)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: f } = await admin.from("service_findings").select("id, order_id, severity").eq("id", findingId).maybeSingle();
    if (!f) return { ok: false, code: "err_svc_notfound" };
    const { user, order } = await needOrder(f.order_id, ["provider"]);
    const type = await getType(order.service_code);
    if (order.status !== "warranty" || !type?.recheck || f.severity === "ok") return { ok: false, code: "err_svc_state" };
    const n = note ? cleanText(note, 600) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    const up = await admin.from("service_findings").update({ fix_status: status, fix_note: n, rechecked_at: new Date().toISOString() }).eq("id", findingId).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("recheck_failed");
    await notifyUser(order.customer_id, { kind: "svc_recheck_update", href: `/my-services/${order.id}`, dedupeKey: `svcrc:${order.id}:${Math.floor(Date.now() / 3_600_000)}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.recheck", entity: "service_findings", entityId: findingId, detail: { status } });
    rv(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}
