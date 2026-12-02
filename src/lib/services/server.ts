import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { isStaffUser } from "@/lib/listings/server";
import { createPayment } from "@/lib/pay/server";
import { notifyUser } from "@/lib/notify/server";
import { audit } from "@/lib/audit/server";
import { bangkokToday, canTransition, milestonePlan, payoutOf, PROGRESS_DUE_AT, type Split } from "./rules";

export type ServiceType = {
  code: string; group_no: number; num: string; flow: string; wave: number; active: boolean; sort: number;
  name_th: string; name_en: string; name_zh: string | null; desc_th: string | null; desc_en: string | null;
  price_mode: string; base_price: number | null; fee_pct: number; deposit_pct: number; progress_pct: number; handover_pct: number; retention_pct: number;
  warranty_days: number; min_photos: number; requires_license: boolean; license_note: string | null; phases: unknown; checklist: unknown; visits: number; visit_every_days: number;
  audience: "public" | "pilot"; options: unknown; report_mode: "findings" | "files" | "both"; recheck: boolean; unit_th: string | null; unit_en: string | null;
};
export type OrderRow = {
  id: string; customer_id: string; service_code: string; listing_id: string | null; title: string; address: string | null; province: string | null; description: string | null;
  area_sqm: number | null; budget_min: number | null; budget_max: number | null; desired_date: string | null; status: string; disputed_from: string | null;
  provider_id: string | null; matched_at: string | null; survey_at: string | null; total_thb: number | null; fee_pct: number | null; fee_thb: number | null;
  deposit_pct: number | null; progress_pct: number | null; handover_pct: number | null; retention_pct: number | null; warranty_days: number | null; min_photos: number | null;
  contract_body: string | null; contract_sha256: string | null; signed_name: string | null; signed_at: string | null; start_date: string | null; end_date: string | null;
  started_at: string | null; ready_at: string | null; accepted_at: string | null; accepted_name: string | null; accept_remarks: string | null; warranty_until: string | null;
  closed_at: string | null; cancelled_reason: string | null; needs_coordinator: boolean; progress: number; created_at: string; updated_at: string;
  units: number | null; options: { code: string; th: string; en: string; price: number }[]; repair_id: string | null;
};
export type Viewer = "customer" | "provider" | "staff";

export const ORDER_COLS = "id, customer_id, service_code, listing_id, title, address, province, description, area_sqm, budget_min, budget_max, desired_date, status, disputed_from, provider_id, matched_at, survey_at, total_thb, fee_pct, fee_thb, deposit_pct, progress_pct, handover_pct, retention_pct, warranty_days, min_photos, contract_body, contract_sha256, signed_name, signed_at, start_date, end_date, started_at, ready_at, accepted_at, accepted_name, accept_remarks, warranty_until, closed_at, cancelled_reason, needs_coordinator, progress, created_at, updated_at, units, options, repair_id";

export const typeName = (t: Pick<ServiceType, "name_th" | "name_en" | "name_zh">, ui: string) => (ui === "zh" && t.name_zh ? t.name_zh : ui === "en" || ui === "zh" ? t.name_en : t.name_th);
export const typeDesc = (t: Pick<ServiceType, "desc_th" | "desc_en">, ui: string) => (ui === "th" ? t.desc_th : t.desc_en ?? t.desc_th);

const TYPE_COLS = "code, group_no, num, flow, wave, active, sort, name_th, name_en, name_zh, desc_th, desc_en, price_mode, base_price, fee_pct, deposit_pct, progress_pct, handover_pct, retention_pct, warranty_days, min_photos, requires_license, license_note, phases, checklist, visits, visit_every_days, audience, options, report_mode, recheck, unit_th, unit_en";
const numify = (t: Record<string, unknown>) => ({ ...t, base_price: t.base_price == null ? null : Number(t.base_price), fee_pct: Number(t.fee_pct), deposit_pct: Number(t.deposit_pct), progress_pct: Number(t.progress_pct), handover_pct: Number(t.handover_pct), retention_pct: Number(t.retention_pct) }) as unknown as ServiceType;

export async function loadTypes(): Promise<ServiceType[]> {
  const { data } = await supabaseAdmin().from("service_types").select(TYPE_COLS).order("sort");
  return (data ?? []).map(numify);
}
export async function getType(code: string): Promise<ServiceType | null> {
  const { data } = await supabaseAdmin().from("service_types").select(TYPE_COLS).eq("code", code).maybeSingle();
  return data ? numify(data) : null;
}

/** ผู้ใช้เห็น/ขอบริการนี้ได้ไหม — โหมดทดลอง (pilot) เฉพาะผู้ทดลองที่แอดมินเพิ่ม + เจ้าหน้าที่/แอดมิน (ตรวจที่ server ทุกครั้ง ไม่ใช่แค่ซ่อนปุ่ม) */
export async function visibleTypes(types: ServiceType[], userId: string | null): Promise<ServiceType[]> {
  if (!types.some((x) => x.audience === "pilot")) return types;
  let allowed = false;
  if (userId) {
    const { data } = await supabaseAdmin().from("service_pilot_users").select("user_id").eq("user_id", userId).maybeSingle();
    allowed = !!data || (await isStaffOrAdmin(userId));
  }
  return allowed ? types : types.filter((x) => x.audience !== "pilot");
}
export async function canUseType(type: ServiceType, userId: string | null): Promise<boolean> {
  return (await visibleTypes([type], userId)).length === 1;
}

export async function isStaffOrAdmin(userId: string): Promise<boolean> {
  return (await isStaffUser(userId)) || (await isAdminUser(userId));
}
export async function myProvider(userId: string) {
  const { data } = await supabaseAdmin().from("service_providers").select("id, owner_user, name, kind, is_house, status, provinces, service_codes, bio, rating_avg, rating_count, review_note").eq("owner_user", userId).maybeSingle();
  return data as { id: string; owner_user: string; name: string; kind: string; is_house: boolean; status: string; provinces: string[]; service_codes: string[]; bio: string | null; rating_avg: number; rating_count: number; review_note: string | null } | null;
}

/** ใบงาน + บทบาทของผู้ดู (ไม่มีสิทธิ์ = null → หน้า 404) */
export async function orderAccess(userId: string, orderId: string): Promise<{ order: OrderRow; viewer: Viewer } | null> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("service_orders").select(ORDER_COLS).eq("id", orderId).maybeSingle();
  if (!data) return null;
  const order = data as unknown as OrderRow;
  if (order.customer_id === userId) return { order, viewer: "customer" };
  if (order.provider_id) {
    const { data: p } = await admin.from("service_providers").select("owner_user").eq("id", order.provider_id).maybeSingle();
    if (p?.owner_user === userId) return { order, viewer: "provider" };
  }
  if (await isStaffOrAdmin(userId)) return { order, viewer: "staff" };
  return null;
}
export async function needOrder(orderId: string, allow: Viewer[]): Promise<{ user: { id: string }; order: OrderRow; viewer: Viewer }> {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  const a = await orderAccess(user.id, orderId);
  if (!a) throw new Error("err_svc_notfound");
  if (!allow.includes(a.viewer)) throw new Error("err_forbidden");
  return { user, ...a };
}

/** เจ้าหน้าที่ทุกคน (แอดมิน + บทบาท staff) — ใช้แจ้งเตือนคิวงาน */
export async function staffIds(): Promise<string[]> {
  const admin = supabaseAdmin();
  const [{ data: a }, { data: s }] = await Promise.all([admin.from("admins").select("user_id").limit(50), admin.from("profiles").select("id").contains("roles", ["staff"]).limit(50)]);
  return [...new Set([...(a ?? []).map((r) => r.user_id as string), ...(s ?? []).map((r) => r.id as string)])];
}
export async function notifyStaff(kind: string, href: string, dedupeKey: string, data: Record<string, unknown> = {}) {
  for (const id of await staffIds()) await notifyUser(id, { kind, href, dedupeKey: `${dedupeKey}:${id}`, data });
}
export async function providerUser(providerId: string | null): Promise<string | null> {
  if (!providerId) return null;
  const { data } = await supabaseAdmin().from("service_providers").select("owner_user").eq("id", providerId).maybeSingle();
  return (data?.owner_user as string | undefined) ?? null;
}

/** เปลี่ยนสถานะใบงานแบบมีเงื่อนไขสถานะเดิม (กันแข่งกัน) — นับแถวตามกฎ; คืนแถวหลังอัปเดต */
export async function transition(orderId: string, from: string[], to: string, patch: Record<string, unknown> = {}): Promise<void> {
  for (const f of from) if (!canTransition(f, to)) throw new Error("err_svc_state");
  const up = await supabaseAdmin().from("service_orders").update({ status: to, ...patch }).eq("id", orderId).in("status", from).select("id");
  if (up.error) { if (up.error.code === "23514") throw new Error("err_svc_state"); throw up.error; }
  if (up.data?.length !== 1) throw new Error("err_svc_state");
}

/** รายการจ่ายผู้ให้บริการ (12-E): สร้างครั้งเดียวต่อใบงานเมื่อลูกค้ารับมอบ — idempotent (unique order_id) */
export async function createPayout(order: Pick<OrderRow, "id" | "provider_id" | "total_thb" | "fee_pct">): Promise<void> {
  if (!order.provider_id || order.total_thb == null) return;
  const p = payoutOf(Number(order.total_thb), Number(order.fee_pct ?? 0));
  const ins = await supabaseAdmin().from("service_payouts").upsert({ order_id: order.id, provider_id: order.provider_id, gross_thb: p.gross, fee_thb: p.fee, net_thb: p.net }, { onConflict: "order_id", ignoreDuplicates: true }).select("id");
  if (ins.error) throw ins.error;
}

/** หลังลูกค้า/ผู้ประสานงานรับมอบ (สถานะ accepted): มีงวดเงินประกันผลงาน → รอชำระ; ไม่มี → เข้าประกัน (ถ้ามี) หรือปิดงาน — คืน payment id ของงวดสุดท้าย (ถ้ามี) */
/** ใบงานช่างด่วนที่ผูกกับคำขอแจ้งซ่อมของสัญญาเช่า: เริ่ม → "กำลังดำเนินการ" · รับมอบ → "แก้แล้ว" พร้อมค่าใช้จ่ายตามยอดงาน */
export async function syncRepair(orderId: string, to: "open" | "in_progress" | "resolved"): Promise<void> {
  const admin = supabaseAdmin();
  const { data: o } = await admin.from("service_orders").select("repair_id, total_thb").eq("id", orderId).maybeSingle();
  if (!o?.repair_id) return;
  const patch = to === "resolved" ? { status: "resolved", resolved_at: new Date().toISOString(), cost_thb: o.total_thb ?? null } : { status: to };
  await admin.from("maintenance_requests").update(patch).eq("id", o.repair_id).in("status", to === "resolved" ? ["open", "in_progress"] : to === "open" ? ["in_progress"] : ["open"]).select("id");
}

export async function settleAfterAccept(orderId: string): Promise<{ paymentId: string | null; next: "awaiting_retention" | "warranty" | "closed" }> {
  const admin = supabaseAdmin();
  await syncRepair(orderId, "resolved");
  const { data: o } = await admin.from("service_orders").select("id, warranty_days").eq("id", orderId).maybeSingle();
  if (!o) throw new Error("err_svc_notfound");
  const { data: ret } = await admin.from("service_milestones").select("id").eq("order_id", orderId).eq("seq", 4).eq("status", "planned").maybeSingle();
  if (ret) {
    await transition(orderId, ["accepted"], "awaiting_retention");
    return { paymentId: (await dueMilestone(orderId, 4))?.payment_id ?? null, next: "awaiting_retention" };
  }
  const days = Number(o.warranty_days ?? 0);
  if (days > 0) {
    const until = new Date(Date.now() + days * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
    await transition(orderId, ["accepted"], "warranty", { warranty_until: until });
    return { paymentId: null, next: "warranty" };
  }
  await transition(orderId, ["accepted"], "closed", { closed_at: new Date().toISOString() });
  return { paymentId: null, next: "closed" };
}

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

// ───────────────────────── งวดเงิน ─────────────────────────
type MsRow = { id: string; order_id: string; seq: number; kind: string; label: string; amount_thb: number; status: string; payment_id: string | null };

/** งวดถึงกำหนดชำระ → สร้างรายการชำระ (kind=service) ให้ลูกค้าอัปโหลดสลิป; ไม่ throw ถ้างวดนั้นถึงกำหนด/จ่ายไปแล้ว */
export async function dueMilestone(orderId: string, seq: number): Promise<MsRow | null> {
  const admin = supabaseAdmin();
  const { data: o } = await admin.from("service_orders").select("customer_id, title, status").eq("id", orderId).maybeSingle();
  if (!o || o.status === "cancelled") return null;
  const up = await admin.from("service_milestones").update({ status: "due", due_at: new Date().toISOString() }).eq("order_id", orderId).eq("seq", seq).eq("status", "planned").select("id, order_id, seq, kind, label, amount_thb, status, payment_id");
  if (up.error) throw up.error;
  const m = up.data?.[0] as MsRow | undefined;
  if (!m) return null;
  try {
    if (Number(m.amount_thb) <= 0) throw new Error("err_svc_amount");
    const paymentId = await createPayment({ userId: o.customer_id, kind: "service", amount: Number(m.amount_thb), refType: "service_milestone", refId: m.id, meta: { order: orderId, ms: m.kind } });
    const link = await admin.from("service_milestones").update({ payment_id: paymentId }).eq("id", m.id).select("id");
    if (link.error || link.data?.length !== 1) throw link.error ?? new Error("ms_link_failed");
    await notifyUser(o.customer_id, { kind: "svc_payment_due", href: `/pay/${paymentId}`, dedupeKey: `svcdue:${m.id}`, data: { title: o.title } });
    return { ...m, status: "due", payment_id: paymentId };
  } catch (e) {
    await admin.from("service_milestones").update({ status: "planned", due_at: null }).eq("id", m.id).select("id");
    throw e;
  }
}

/** สร้างงวดเงิน + แผนงานจากใบเสนอราคาที่ลูกค้ารับ (ก่อนล็อกใบงาน — ล้มแล้วลบทิ้งได้) */
export async function createMilestones(orderId: string, total: number, split: Split): Promise<void> {
  const plan = milestonePlan(total, split);
  const labels: Record<string, string> = { deposit: "deposit", progress: "progress", handover: "handover", retention: "retention" };
  const ins = await supabaseAdmin().from("service_milestones").insert(plan.map((m) => ({ order_id: orderId, seq: m.seq, kind: m.kind, label: labels[m.kind], pct: m.pct, amount_thb: m.amount }))).select("id");
  if (ins.error || ins.data?.length !== plan.length) throw ins.error ?? new Error("milestones_failed");
}

/** ผลหลังชำระอนุมัติ (เรียกจาก fulfilPayment) — idempotent: งวดที่จ่ายแล้วไม่ทำซ้ำ */
export async function fulfilServicePayment(p: { id: string; user_id: string; ref_id: string | null }): Promise<void> {
  if (!p.ref_id) throw new Error("service_bad_ref");
  const admin = supabaseAdmin();
  const up = await admin.from("service_milestones").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", p.ref_id).eq("status", "due").select("id, order_id, kind, seq");
  if (up.error) throw up.error;
  const m = up.data?.[0];
  if (!m) return; // จ่ายไปแล้ว/ถูกยกเลิก
  const { data: o } = await admin.from("service_orders").select("id, status, provider_id, customer_id, title, warranty_days, start_date").eq("id", m.order_id).maybeSingle();
  if (!o) return;
  const providerUser_ = await providerUser(o.provider_id);
  if (m.kind === "deposit" && o.status === "awaiting_deposit") {
    await transition(o.id, ["awaiting_deposit"], "scheduled");
  } else if (m.kind === "retention" && o.status === "awaiting_retention") {
    const until = new Date(Date.now() + Number(o.warranty_days ?? 0) * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
    await transition(o.id, ["awaiting_retention"], "warranty", { warranty_until: until });
    await notifyUser(o.customer_id, { kind: "svc_warranty_started", href: `/my-services/${o.id}`, dedupeKey: `svcwar:${o.id}`, data: { title: o.title } });
  }
  if (providerUser_) await notifyUser(providerUser_, { kind: "svc_paid", href: `/provider/${o.id}`, dedupeKey: `svcpaid:${m.id}`, data: { title: o.title } });
  await audit({ by: p.user_id, role: "customer", action: "service.milestone_paid", entity: "service_orders", entityId: o.id, detail: { kind: m.kind, seq: m.seq } });
}

/** ความคืบหน้าถึงเกณฑ์ → งวด "ระหว่างทาง" ถึงกำหนด */
export async function maybeDueProgress(orderId: string, progress: number) {
  if (progress >= PROGRESS_DUE_AT) await dueMilestone(orderId, 2);
}

// ───────────────────────── รูปและลิงก์ชั่วคราว ─────────────────────────
export type MediaRow = { id: string; order_id: string; kind: string; log_id: string | null; ref_id: string | null; stage: string | null; storage_path: string; caption: string | null; uploaded_by: string; taken_at: string; created_at: string };
export type SignedMedia = MediaRow & { url: string };
export async function signMedia(rows: MediaRow[]): Promise<SignedMedia[]> {
  if (!rows.length) return [];
  const { data } = await supabaseAdmin().storage.from("service-media").createSignedUrls(rows.map((r) => r.storage_path), 3600);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return rows.map((r) => ({ ...r, url: byPath.get(r.storage_path) ?? "" })).filter((r) => r.url);
}

export async function recomputeProviderRating(providerId: string) {
  const admin = supabaseAdmin();
  const { data } = await admin.from("service_reviews").select("rating").eq("provider_id", providerId);
  const n = data?.length ?? 0;
  const avg = n ? (data ?? []).reduce((s, r) => s + Number(r.rating), 0) / n : 0;
  await admin.from("service_providers").update({ rating_avg: Math.round(avg * 100) / 100, rating_count: n }).eq("id", providerId).select("id");
}

export const todayBkk = () => bangkokToday();
