"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fail, isUuid, needStaff, type Result } from "@/lib/engage/server";
import { fulfilPayment } from "@/lib/pay/server";
import { normalizeTarget } from "@/lib/pay/promptpay";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import type { PayKind } from "@/lib/pay/rules";

/** ตรวจสลิป: อนุมัติ/ปฏิเสธ — เจ้าหน้าที่ตรวจเองไม่ได้; อนุมัติแล้วจึงเกิดผล (Boost/แพ็กเกจ/ปลดล็อก/...) */
export async function reviewPaymentAction(id: string, decision: "approved" | "rejected", note?: string): Promise<Result> {
  try {
    const staff = await needStaff();
    if (!isUuid(id) || (decision !== "approved" && decision !== "rejected")) return { ok: false, code: "err_unknown" };
    const n = (note ?? "").trim().slice(0, 300);
    if (decision === "rejected" && n.length < 3) return { ok: false, code: "err_review_note" };
    if (/[<>]/.test(n)) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: p } = await admin.from("payments").select("id, user_id, kind, ref_type, ref_id, amount_thb, meta, status").eq("id", id).maybeSingle();
    if (!p) return { ok: false, code: "err_unknown" };
    if (p.user_id === staff.id) return { ok: false, code: "err_self_review" };
    const up = await admin.from("payments").update({ status: decision, reviewed_by: staff.id, reviewed_at: new Date().toISOString(), review_note: n || null }).eq("id", id).eq("status", "awaiting_review").select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_pay_state" };
    if (decision === "approved") {
      try {
        await fulfilPayment({ id: p.id, user_id: p.user_id, kind: p.kind as PayKind, ref_type: p.ref_type, ref_id: p.ref_id, amount_thb: Number(p.amount_thb), meta: (p.meta ?? {}) as Record<string, unknown> });
      } catch (e) {
        // ทำผลไม่สำเร็จ → คืนเป็น "รอตรวจ" เพื่อให้ลองใหม่ ไม่ทิ้งเงินที่อนุมัติแล้วแต่ไม่ได้ของ
        await admin.from("payments").update({ status: "awaiting_review", reviewed_by: null, reviewed_at: null }).eq("id", id).select("id");
        console.error("[pay] fulfil failed:", (e as Error)?.message);
        return { ok: false, code: "err_pay_fulfil" };
      }
      await trackEvent("payment_approved", p.user_id, p.kind);
    }
    await notifyUser(p.user_id, { kind: decision === "approved" ? "payment_approved" : "payment_rejected", href: "/payments", dedupeKey: `pay:${id}:${decision}` });
    await audit({ by: staff.id, role: "staff", action: decision === "approved" ? "payment.approve" : "payment.reject", entity: "payments", entityId: id, detail: { kind: p.kind, amount: Number(p.amount_thb) } });
    revalidatePath("/admin/payments");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function savePricesAction(rows: { code: string; amount: number; active: boolean }[]): Promise<Result> {
  try {
    const me = await requireAdmin();
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 40) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    for (const r of rows) {
      if (!/^[a-z][a-z0-9_]{2,39}$/.test(String(r.code)) || !Number.isFinite(r.amount) || r.amount < 0 || r.amount > 10_000_000) return { ok: false, code: "err_price_invalid" };
      const up = await admin.from("price_list").update({ amount_thb: Math.round(r.amount * 100) / 100, active: Boolean(r.active), updated_by: me.id }).eq("code", r.code).select("code");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("price_update_failed");
    }
    await audit({ by: me.id, role: "admin", action: "settings.pricing", entity: "price_list", detail: { rows: rows.length } });
    revalidatePath("/admin/pricing"); revalidatePath("/plans");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function savePaymentTargetAction(promptpayId: string, accountName: string): Promise<Result> {
  try {
    const me = await requireAdmin();
    const t = normalizeTarget(promptpayId);
    const name = String(accountName ?? "").trim();
    if (!t) return { ok: false, code: "err_promptpay_invalid" };
    if (name.length < 2 || name.length > 80 || /[<>]/.test(name)) return { ok: false, code: "err_message_invalid" };
    const up = await supabaseAdmin().from("platform_settings").update({ payment: { promptpay_id: String(promptpayId).replace(/[\s-]/g, ""), account_name: name }, updated_by: me.id }).eq("id", 1).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("payment_target_failed");
    await audit({ by: me.id, role: "admin", action: "settings.payment_target", entity: "platform_settings", entityId: "1", detail: { kind: t.kind } });
    revalidatePath("/admin/pricing");
    return { ok: true };
  } catch (e) { return fail(e); }
}
