"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { generateKey } from "@/lib/api/keys";
import { invoiceAmount, monthStart, previousMonth } from "@/lib/api/limits";
import { cleanBrand, cleanOrigins, type Brand } from "@/lib/api/embed";
import type { ActionResult } from "./admin";

const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message ?? ""; if (m.startsWith("err_")) return { ok: false, code: m }; console.error("[partners]", m); return { ok: false, code: "err_unknown" }; };
type R<T = object> = ({ ok: true } & T) | { ok: false; code: string };

export type PartnerInput = { name: string; note?: string; quota: number; hardLimit: number; baseFee: number; overage: number; ratePerMin: number; origins: string; brand: Brand };
function check(i: PartnerInput): { ok: true; row: Record<string, unknown> } | { ok: false; code: string } {
  const name = String(i.name ?? "").trim();
  if (name.length < 2 || name.length > 80 || /[<>]/.test(name)) return { ok: false, code: "err_partner_invalid" };
  const nums = [i.quota, i.hardLimit, i.baseFee, i.overage, i.ratePerMin];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return { ok: false, code: "err_partner_invalid" };
  if (i.hardLimit < i.quota || i.ratePerMin < 1 || i.ratePerMin > 6000 || i.baseFee > 1e7 || i.overage > 1000) return { ok: false, code: "err_partner_invalid" };
  const o = cleanOrigins(String(i.origins ?? ""));
  if (!o.ok) return { ok: false, code: "err_origin_invalid" };
  return { ok: true, row: { name, note: i.note ? String(i.note).slice(0, 300) : null, monthly_quota: Math.floor(i.quota), hard_limit: Math.floor(i.hardLimit), base_fee_thb: i.baseFee, overage_thb: i.overage, rate_per_min: Math.floor(i.ratePerMin), allowed_origins: o.origins, brand: cleanBrand(i.brand ?? {}) } };
}

export async function createPartnerAction(i: PartnerInput): Promise<R<{ id: string }>> {
  try {
    const me = await requireAdmin();
    const c = check(i); if (!c.ok) return c;
    const ins = await supabaseAdmin().from("api_partners").insert({ ...c.row, created_by: me.id }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("partner_failed");
    await audit({ by: me.id, role: "admin", action: "partner.create", entity: "api_partners", entityId: ins.data[0].id });
    revalidatePath("/admin/partners");
    return { ok: true, id: ins.data[0].id };
  } catch (e) { return fail(e); }
}

export async function updatePartnerAction(id: string, i: PartnerInput, status: "active" | "suspended"): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id) || (status !== "active" && status !== "suspended")) return { ok: false, code: "err_unknown" };
    const c = check(i); if (!c.ok) return c;
    const up = await supabaseAdmin().from("api_partners").update({ ...c.row, status }).eq("id", id).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("partner_update_failed");
    await audit({ by: me.id, role: "admin", action: "partner.update", entity: "api_partners", entityId: id, detail: { status } });
    revalidatePath("/admin/partners");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** สร้าง key: คืน key เต็มครั้งเดียว (ฐานข้อมูลเก็บแค่ hash + prefix) */
export async function createKeyAction(partnerId: string, label: string): Promise<R<{ key: string; prefix: string }>> {
  try {
    const me = await requireAdmin();
    const l = String(label ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(partnerId) || l.length < 1 || l.length > 60 || /[<>]/.test(l)) return { ok: false, code: "err_partner_invalid" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("api_keys").select("id", { count: "exact", head: true }).eq("partner_id", partnerId).is("revoked_at", null);
    if ((count ?? 0) >= 10) return { ok: false, code: "err_key_limit" };
    const g = generateKey("live");
    const ins = await admin.from("api_keys").insert({ partner_id: partnerId, label: l, prefix: g.prefix, key_hash: g.hash, created_by: me.id }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("key_failed");
    await audit({ by: me.id, role: "admin", action: "partner.key_create", entity: "api_keys", entityId: ins.data[0].id, detail: { partner: partnerId } });
    revalidatePath("/admin/partners");
    return { ok: true, key: g.key, prefix: g.prefix };
  } catch (e) { return fail(e); }
}

export async function revokeKeyAction(keyId: string): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(keyId)) return { ok: false, code: "err_unknown" };
    const up = await supabaseAdmin().from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", keyId).is("revoked_at", null).select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_unknown" };
    await audit({ by: me.id, role: "admin", action: "partner.key_revoke", entity: "api_keys", entityId: keyId });
    revalidatePath("/admin/partners");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ออก/คำนวณใบแจ้งหนี้ของเดือน (ค่าเริ่มต้น = เดือนก่อน) — ฉบับร่างคำนวณใหม่ได้ ที่ออกแล้วแก้ไม่ได้ */
export async function generateInvoiceAction(partnerId: string, period?: string): Promise<R<{ amount: number }>> {
  try {
    const me = await requireAdmin();
    const per = period && /^\d{4}-\d{2}(-01)?$/.test(period) ? monthStart(period) : previousMonth();
    const admin = supabaseAdmin();
    const { data: p } = await admin.from("api_partners").select("id, monthly_quota, base_fee_thb, overage_thb").eq("id", partnerId).maybeSingle();
    if (!p) return { ok: false, code: "err_unknown" };
    const { data: u } = await admin.from("api_usage").select("calls").eq("partner_id", partnerId).eq("month", per);
    const calls = (u ?? []).reduce((s, r) => s + r.calls, 0);
    const { overageCalls, amount } = invoiceAmount({ calls, included: p.monthly_quota, baseFee: Number(p.base_fee_thb), overagePrice: Number(p.overage_thb) });
    const { data: have } = await admin.from("api_invoices").select("id, status").eq("partner_id", partnerId).eq("period", per).maybeSingle();
    if (have && have.status !== "draft") return { ok: false, code: "err_invoice_locked" };
    const row = { partner_id: partnerId, period: per, calls, included: p.monthly_quota, overage_calls: overageCalls, amount_thb: amount, status: "draft" as const };
    const w = have ? await admin.from("api_invoices").update(row).eq("id", have.id).select("id") : await admin.from("api_invoices").insert(row).select("id");
    if (w.error || w.data?.length !== 1) throw w.error ?? new Error("invoice_failed");
    await audit({ by: me.id, role: "admin", action: "partner.invoice_generate", entity: "api_invoices", entityId: w.data[0].id, detail: { calls, amount } });
    revalidatePath("/admin/partners");
    return { ok: true, amount };
  } catch (e) { return fail(e); }
}

export async function setInvoiceStatusAction(id: string, status: "issued" | "paid" | "void"): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["issued", "paid", "void"].includes(status)) return { ok: false, code: "err_unknown" };
    const from = status === "issued" ? ["draft"] : status === "paid" ? ["issued"] : ["draft", "issued"];
    const now = new Date().toISOString();
    const up = await supabaseAdmin().from("api_invoices").update({ status, ...(status === "issued" ? { issued_at: now } : {}), ...(status === "paid" ? { paid_at: now } : {}) }).eq("id", id).in("status", from).select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_invoice_state" };
    await audit({ by: me.id, role: "admin", action: "partner.invoice_status", entity: "api_invoices", entityId: id, detail: { status } });
    revalidatePath("/admin/partners");
    return { ok: true };
  } catch (e) { return fail(e); }
}
