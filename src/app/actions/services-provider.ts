"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needUser, type Result } from "@/lib/engage/server";
import { notifyUser } from "@/lib/notify/server";
import { applyCredit, canLog, parsePhases, parseQuoteItems, PROGRESS_DUE_AT, schedulePhases, validateSplit, type Split } from "@/lib/services/rules";
import { dueMilestone, getType, isStaffOrAdmin, maybeDueProgress, myProvider, needOrder, notifyStaff, todayBkk, transition } from "@/lib/services/server";
import { featureEnabled } from "@/lib/flags/server";

const revalidate = (id: string) => { revalidatePath(`/my-services/${id}`); revalidatePath(`/provider/${id}`); revalidatePath("/provider"); revalidatePath("/my-services"); revalidatePath("/admin/services"); };

// ───────────────────────── สมัครเป็นผู้ให้บริการ ─────────────────────────
export type ProviderApplyInput = { name: string; kind: string; provinces: string[]; serviceCodes: string[]; bio?: string };
export async function applyProviderAction(input: ProviderApplyInput): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    if (!(await featureEnabled("services"))) return { ok: false, code: "err_svc_off" };
    const name = cleanText(input.name, 120), bio = input.bio ? cleanText(input.bio, 800) : null;
    if (!name || name.length < 2 || (input.bio && !bio)) return { ok: false, code: "err_message_invalid" };
    if (!["company", "team", "individual"].includes(input.kind)) return { ok: false, code: "err_unknown" };
    const provinces = [...new Set((input.provinces ?? []).filter((p) => /^[a-z_]{2,40}$/.test(p)))].slice(0, 20);
    const types = await supabaseAdmin().from("service_types").select("code").in("code", (input.serviceCodes ?? []).slice(0, 60));
    const codes = (types.data ?? []).map((r) => r.code as string);
    if (provinces.length === 0 || codes.length === 0) return { ok: false, code: "err_svc_provider_fields" };
    if (await myProvider(user.id)) return { ok: false, code: "err_svc_provider_exists" };
    const ins = await supabaseAdmin().from("service_providers").insert({ owner_user: user.id, name, kind: input.kind, provinces, service_codes: codes, bio }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("provider_failed");
    await notifyStaff("svc_provider_apply", "/admin/services/providers", `svcpa:${ins.data[0].id}`, {});
    await audit({ by: user.id, role: "customer", action: "service.provider_apply", entity: "service_providers", entityId: ins.data[0].id as string, detail: { services: codes.length } });
    revalidatePath("/provider/apply"); revalidatePath("/admin/services/providers");
    return { ok: true, id: ins.data[0].id as string };
  } catch (e) { return fail(e); }
}

// ───────────────────────── รับงาน · นัดสำรวจ · ใบเสนอราคา ─────────────────────────
export async function scheduleSurveyAction(orderId: string, surveyAt: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    const t = new Date(surveyAt).getTime();
    if (!Number.isFinite(t) || t < Date.now() - 3600_000 || t > Date.now() + 60 * 86_400_000) return { ok: false, code: "err_svc_date" };
    await transition(order.id, ["matched", "survey"], "survey", { survey_at: new Date(t).toISOString() });
    await notifyUser(order.customer_id, { kind: "svc_survey", href: `/my-services/${order.id}`, dedupeKey: `svcsv:${order.id}:${Math.floor(t / 3600_000)}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.survey_schedule", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function declineJobAction(orderId: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    await transition(order.id, ["matched"], "requested", { provider_id: null, matched_by: null, matched_at: null });
    await notifyStaff("svc_declined", `/admin/services/${order.id}`, `svcdc:${order.id}:${Date.now() >> 14}`, { title: order.title });
    await audit({ by: user.id, role: "agent", action: "service.decline", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export type QuoteInput = { items: unknown; phases: unknown; split: Split; proposedStart: string; note?: string };
export async function submitQuoteAction(orderId: string, input: QuoteInput): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "survey") return { ok: false, code: "err_svc_state" };
    const type = await getType(order.service_code);
    if (!type) return { ok: false, code: "err_svc_notfound" };
    const q = parseQuoteItems(input.items);
    const ph = parsePhases(input.phases);
    if (!q || !ph) return { ok: false, code: "err_svc_quote_invalid" };
    const split = { deposit: Number(input.split?.deposit), progress: Number(input.split?.progress), handover: Number(input.split?.handover), retention: Number(input.split?.retention) };
    if (!validateSplit(split, { retention: type.retention_pct })) return { ok: false, code: "err_svc_split" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.proposedStart) || input.proposedStart < todayBkk()) return { ok: false, code: "err_svc_date" };
    const note = input.note ? cleanText(input.note, 1000) : null;
    if (input.note && !note) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: last } = await admin.from("service_quotes").select("version").eq("order_id", order.id).order("version", { ascending: false }).limit(1);
    const duration = ph.reduce((s, p) => s + p.days, 0);
    await admin.from("service_quotes").update({ status: "superseded" }).eq("order_id", order.id).eq("status", "submitted").select("id");
    const ins = await admin.from("service_quotes").insert({
      order_id: order.id, provider_id: order.provider_id, version: (last?.[0]?.version ?? 0) + 1, items: q.items, subtotal: q.subtotal, duration_days: Math.min(365, duration), proposed_start: input.proposedStart,
      deposit_pct: split.deposit, progress_pct: split.progress, handover_pct: split.handover, retention_pct: split.retention, phases: ph, note,
    }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("quote_failed");
    await transition(order.id, ["survey"], "quoted");
    await notifyUser(order.customer_id, { kind: "svc_quote_ready", href: `/my-services/${order.id}`, dedupeKey: `svcqr:${ins.data[0].id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.quote_submit", entity: "service_orders", entityId: order.id, detail: { total: q.subtotal, days: duration } });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ทำงาน + รายงานรายวัน ─────────────────────────
export async function startWorkAction(orderId: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "scheduled") return { ok: false, code: "err_svc_state" };
    if (order.start_date && order.start_date > todayBkk()) return { ok: false, code: "err_svc_too_early" };
    await transition(order.id, ["scheduled"], "in_progress", { started_at: new Date().toISOString() });
    const admin = supabaseAdmin();
    await admin.from("service_phases").update({ status: "doing" }).eq("order_id", order.id).eq("seq", 1).eq("status", "pending").select("id");
    await notifyUser(order.customer_id, { kind: "svc_started", href: `/my-services/${order.id}`, dedupeKey: `svcst:${order.id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.start", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export type LogInput = { date?: string; summary: string; progress: number; tasks?: { t: string; done: boolean }[]; donePhaseIds?: string[]; delayReason?: string; delayDays?: number; issues?: string };
export async function saveLogAction(orderId: string, input: LogInput): Promise<Result<{ logId: string }>> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (!canLog(order.status)) return { ok: false, code: "err_svc_state" };
    const today = todayBkk();
    const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : today;
    const min = new Date(today + "T00:00:00Z").getTime() - 3 * 86_400_000;
    if (date > today || new Date(date + "T00:00:00Z").getTime() < min) return { ok: false, code: "err_svc_date" };
    const summary = cleanText(input.summary, 1500);
    if (!summary || summary.length < 3) return { ok: false, code: "err_message_invalid" };
    const progress = Math.round(Number(input.progress));
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) return { ok: false, code: "err_svc_progress" };
    if (progress < order.progress) return { ok: false, code: "err_svc_progress_down" };
    const tasks = (input.tasks ?? []).slice(0, 30).map((x) => ({ t: cleanText(x.t, 160), done: Boolean(x.done) }));
    if (tasks.some((x) => !x.t)) return { ok: false, code: "err_message_invalid" };
    const issues = input.issues ? cleanText(input.issues, 800) : null;
    if (input.issues && !issues) return { ok: false, code: "err_message_invalid" };
    const reason = input.delayReason && ["weather", "material", "customer", "extra", "other"].includes(input.delayReason) ? input.delayReason : null;
    const delayDays = reason ? Math.max(0, Math.min(60, Math.round(Number(input.delayDays ?? 0)))) : null;
    const admin = supabaseAdmin();

    // รูป: ที่อัปโหลดแล้วแต่ยังไม่ผูกรายงาน (ของผู้เขียนคนนี้) + ที่ผูกกับรายงานวันนั้นอยู่แล้ว ต้องไม่น้อยกว่าขั้นต่ำของชนิดงาน
    const { data: existing } = await admin.from("service_logs").select("id").eq("order_id", order.id).eq("log_date", date).maybeSingle();
    const { data: loose } = await admin.from("service_media").select("id").eq("order_id", order.id).eq("kind", "log").is("log_id", null).eq("uploaded_by", user.id);
    let have = loose?.length ?? 0;
    if (existing) { const { count } = await admin.from("service_media").select("id", { count: "exact", head: true }).eq("log_id", existing.id); have += count ?? 0; }
    if (have < (order.min_photos ?? 0)) return { ok: false, code: "err_svc_photos_min" };

    const row = { order_id: order.id, log_date: date, author_id: user.id, summary, progress_pct: progress, tasks, delay_reason: reason, delay_days: delayDays, issues, updated_at: new Date().toISOString() };
    const up = existing
      ? await admin.from("service_logs").update(row).eq("id", existing.id).select("id")
      : await admin.from("service_logs").insert(row).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("log_failed");
    const logId = up.data[0].id as string;
    if (loose?.length) await admin.from("service_media").update({ log_id: logId }).in("id", loose.map((m) => m.id)).select("id");

    // phase ที่ทำเสร็จ → done; ตัวแรกที่ยังไม่เสร็จ → doing
    const done = (input.donePhaseIds ?? []).filter(isUuid);
    if (done.length) await admin.from("service_phases").update({ status: "done", done_at: new Date().toISOString() }).eq("order_id", order.id).in("id", done).neq("status", "done").select("id");
    const { data: phs } = await admin.from("service_phases").select("id, status, seq").eq("order_id", order.id).order("seq");
    const firstOpen = (phs ?? []).find((p) => p.status !== "done");
    if (firstOpen && firstOpen.status === "pending") await admin.from("service_phases").update({ status: "doing" }).eq("id", firstOpen.id).select("id");
    await admin.from("service_orders").update({ progress }).eq("id", order.id).select("id");
    await maybeDueProgress(order.id, progress);
    await notifyUser(order.customer_id, { kind: "svc_log_posted", href: `/my-services/${order.id}`, dedupeKey: `svclog:${order.id}:${date}`, data: { title: order.title } });
    if (reason && (delayDays ?? 0) > 0) await notifyUser(order.customer_id, { kind: "svc_delay", href: `/my-services/${order.id}`, dedupeKey: `svcdl:${order.id}:${date}`, data: { title: order.title } });
    revalidate(order.id);
    return { ok: true, logId };
  } catch (e) { return fail(e); }
}

export async function proposeChangeAction(orderId: string, input: { title: string; detail?: string; amount: number; daysDelta: number }): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (!["in_progress", "rework", "paused"].includes(order.status)) return { ok: false, code: "err_svc_state" };
    const title = cleanText(input.title, 140), detail = input.detail ? cleanText(input.detail, 1000) : null;
    const amount = Math.round(Number(input.amount) * 100) / 100, days = Math.round(Number(input.daysDelta));
    if (!title || title.length < 3 || (input.detail && !detail)) return { ok: false, code: "err_message_invalid" };
    if (!Number.isFinite(amount) || !Number.isFinite(days) || Math.abs(amount) > 10_000_000 || days < -60 || days > 60 || (amount === 0 && days === 0)) return { ok: false, code: "err_svc_numbers" };
    const admin = supabaseAdmin();
    if (amount < 0) {
      const { data: ms } = await admin.from("service_milestones").select("id, seq, kind, amount_thb, status").eq("order_id", order.id);
      if (!applyCredit((ms ?? []).map((m) => ({ id: m.id as string, seq: m.seq as number, kind: m.kind as string, amount_thb: Number(m.amount_thb), status: m.status as string })), amount)) return { ok: false, code: "err_svc_change_credit" };
    }
    const { count } = await admin.from("service_changes").select("id", { count: "exact", head: true }).eq("order_id", order.id).eq("status", "proposed");
    if ((count ?? 0) >= 5) return { ok: false, code: "err_svc_too_many" };
    const ins = await admin.from("service_changes").insert({ order_id: order.id, proposed_by: user.id, title, detail, amount_thb: amount, days_delta: days }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("change_failed");
    await notifyUser(order.customer_id, { kind: "svc_change_proposed", href: `/my-services/${order.id}`, dedupeKey: `svcchp:${ins.data[0].id}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.change_propose", entity: "service_changes", entityId: ins.data[0].id as string, detail: { amount, days } });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function cancelChangeAction(changeId: string): Promise<Result> {
  try {
    if (!isUuid(changeId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: ch } = await admin.from("service_changes").select("id, order_id, status").eq("id", changeId).maybeSingle();
    if (!ch) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(ch.order_id, ["provider"]);
    const up = await admin.from("service_changes").update({ status: "cancelled", decided_at: new Date().toISOString() }).eq("id", ch.id).eq("status", "proposed").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ส่งงานตรวจรับ · แก้งาน ─────────────────────────
async function openInspection(orderId: string, round: number, titles: string[], customerId: string) {
  const admin = supabaseAdmin();
  const ins = await admin.from("service_inspections").insert({ order_id: orderId, round }).select("id");
  if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("inspection_failed");
  const id = ins.data[0].id as string;
  const rows = titles.slice(0, 60).map((title, i) => ({ inspection_id: id, order_id: orderId, seq: i + 1, title }));
  const it = await admin.from("service_inspection_items").insert(rows).select("id");
  if (it.error || it.data?.length !== rows.length) throw it.error ?? new Error("inspection_items_failed");
  void customerId;
}

export async function markReadyAction(orderId: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "in_progress") return { ok: false, code: "err_svc_state" };
    const admin = supabaseAdmin();
    const { data: phs } = await admin.from("service_phases").select("status").eq("order_id", order.id);
    if (order.progress < 100 || !(phs ?? []).length || (phs ?? []).some((p) => p.status !== "done")) return { ok: false, code: "err_svc_not_complete" };
    const type = await getType(order.service_code);
    const { data: prof } = await admin.from("profiles").select("lang").eq("id", order.customer_id).maybeSingle();
    const en = prof?.lang === "en";
    const list = Array.isArray(type?.checklist) ? (type!.checklist as { th: string; en: string }[]) : [];
    const titles = list.length ? list.map((c) => (en ? c.en : c.th)) : [en ? "Work completed as agreed" : "งานเสร็จตามขอบเขตที่ตกลง"];
    const { data: last } = await admin.from("service_inspections").select("round").eq("order_id", order.id).order("round", { ascending: false }).limit(1);
    await transition(order.id, ["in_progress"], "ready_for_inspection", { ready_at: new Date().toISOString() });
    await openInspection(order.id, (last?.[0]?.round ?? 0) + 1, titles, order.customer_id);
    await dueMilestone(order.id, 3);
    await notifyUser(order.customer_id, { kind: "svc_ready", href: `/my-services/${order.id}`, dedupeKey: `svcrd:${order.id}:${Date.now() >> 20}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.ready", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function fixDefectAction(defectId: string, note: string): Promise<Result> {
  try {
    if (!isUuid(defectId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: d } = await admin.from("service_defects").select("id, order_id, status").eq("id", defectId).maybeSingle();
    if (!d) return { ok: false, code: "err_svc_notfound" };
    const { order } = await needOrder(d.order_id, ["provider"]);
    const n = cleanText(note, 600);
    if (!n || n.length < 3) return { ok: false, code: "err_message_invalid" };
    if (order.status !== "rework" || d.status !== "open") return { ok: false, code: "err_svc_state" };
    const up = await admin.from("service_defects").update({ status: "fixed", fixed_note: n, fixed_at: new Date().toISOString() }).eq("id", defectId).eq("status", "open").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** แก้ครบทุกข้อ → ส่งให้ลูกค้าตรวจซ้ำเฉพาะข้อที่แก้ (รอบใหม่) */
export async function resubmitInspectionAction(orderId: string): Promise<Result> {
  try {
    const { user, order } = await needOrder(orderId, ["provider"]);
    if (order.status !== "rework") return { ok: false, code: "err_svc_state" };
    const admin = supabaseAdmin();
    const { data: ds } = await admin.from("service_defects").select("title, status").eq("order_id", order.id).in("status", ["open", "fixed"]);
    if (!(ds ?? []).length || (ds ?? []).some((d) => d.status === "open")) return { ok: false, code: "err_svc_defects_open" };
    const { data: last } = await admin.from("service_inspections").select("round").eq("order_id", order.id).order("round", { ascending: false }).limit(1);
    await transition(order.id, ["rework"], "ready_for_inspection", { ready_at: new Date().toISOString() });
    await openInspection(order.id, (last?.[0]?.round ?? 0) + 1, (ds ?? []).map((d) => d.title as string), order.customer_id);
    await notifyUser(order.customer_id, { kind: "svc_reinspect", href: `/my-services/${order.id}`, dedupeKey: `svcri:${order.id}:${(last?.[0]?.round ?? 0) + 1}`, data: { title: order.title } });
    await audit({ by: user.id, role: "agent", action: "service.reinspect", entity: "service_orders", entityId: order.id });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function resolveWarrantyClaimAction(claimId: string, status: "in_progress" | "resolved" | "rejected", resolution?: string): Promise<Result> {
  try {
    if (!isUuid(claimId) || !["in_progress", "resolved", "rejected"].includes(status)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: c } = await admin.from("service_warranty_claims").select("id, order_id, status").eq("id", claimId).maybeSingle();
    if (!c) return { ok: false, code: "err_svc_notfound" };
    const { user, order, viewer } = await needOrder(c.order_id, ["provider", "staff"]);
    const res = resolution ? cleanText(resolution, 600) : null;
    if ((status !== "in_progress" && (!res || res.length < 3)) || (resolution && !res)) return { ok: false, code: "err_message_invalid" };
    if (!["open", "in_progress"].includes(c.status)) return { ok: false, code: "err_svc_state" };
    const up = await admin.from("service_warranty_claims").update({ status, resolution: res, resolved_at: status === "in_progress" ? null : new Date().toISOString() }).eq("id", claimId).in("status", ["open", "in_progress"]).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_svc_state" };
    await notifyUser(order.customer_id, { kind: "svc_claim_update", href: `/my-services/${order.id}`, dedupeKey: `svccu:${claimId}:${status}`, data: { title: order.title } });
    await audit({ by: user.id, role: viewer === "staff" ? "staff" : "agent", action: "service.warranty_resolve", entity: "service_warranty_claims", entityId: claimId, detail: { status } });
    revalidate(order.id);
    return { ok: true };
  } catch (e) { return fail(e); }
}

void PROGRESS_DUE_AT; void schedulePhases; void isStaffOrAdmin;
