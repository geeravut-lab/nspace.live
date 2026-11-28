"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fail, isUuid, needUser, type Result } from "@/lib/engage/server";
import { isStaffUser } from "@/lib/listings/server";
import { activePlan, createPayment, priceOf, startBoost } from "@/lib/pay/server";
import { BOOST_CODES, isBoostCode, isPlanKey, PLANS } from "@/lib/pay/rules";
import { trackEvent } from "@/lib/analytics/server";

type PayStart = Result<{ paymentId?: string; done?: boolean }>;

async function ownedListing(userId: string, listingId: unknown) {
  if (!isUuid(listingId)) throw new Error("err_listing_notfound");
  const { data: l } = await supabaseAdmin().from("listings").select("id, owner_id, slug, status, deleted_at").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== userId || l.deleted_at) throw new Error("err_listing_notfound");
  return l;
}

/** Boost: ใช้เครดิตของแพ็กเกจก่อน (7 วัน) — ไม่มีเครดิต = สร้างรายการชำระ */
export async function startBoostAction(listingId: string, code: string): Promise<PayStart> {
  try {
    const user = await needUser();
    if (!isBoostCode(code)) return { ok: false, code: "err_unknown" };
    const l = await ownedListing(user.id, listingId);
    if (l.status !== "published") return { ok: false, code: "err_boost_not_published" };
    const price = await priceOf(code);
    if (!price) return { ok: false, code: "err_price_off" };
    const admin = supabaseAdmin();
    if (code === "boost_7d") {
      const plan = await activePlan(user.id);
      if (plan && plan.boost_credits > 0) {
        const dec = await admin.from("subscriptions").update({ boost_credits: plan.boost_credits - 1 }).eq("id", plan.id).eq("boost_credits", plan.boost_credits).select("id");
        if (!dec.error && dec.data?.length === 1) {
          await startBoost(l.id, user.id, BOOST_CODES[code], "plan_credit", null);
          await audit({ by: user.id, role: "owner", action: "boost.start", entity: "listings", entityId: l.id, detail: { via: "plan_credit", days: 7 } });
          revalidatePath("/owner");
          return { ok: true, done: true };
        }
      }
    }
    const paymentId = await createPayment({ userId: user.id, kind: "boost", amount: price.amount_thb, refType: "listing", refId: l.id, meta: { code } });
    await audit({ by: user.id, role: "owner", action: "boost.request", entity: "payments", entityId: paymentId, detail: { code } });
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

export async function startPlanAction(plan: string): Promise<PayStart> {
  try {
    const user = await needUser();
    if (!isPlanKey(plan)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: prof } = await admin.from("profiles").select("roles").eq("id", user.id).maybeSingle();
    const roles: string[] = prof?.roles ?? [];
    if (!roles.includes("agent") && !roles.includes("owner")) return { ok: false, code: "err_forbidden" };
    const price = await priceOf(PLANS[plan].code);
    if (!price) return { ok: false, code: "err_price_off" };
    const sub = await admin.from("subscriptions").insert({ user_id: user.id, plan, status: "pending" }).select("id");
    if (sub.error || sub.data?.length !== 1) throw sub.error ?? new Error("sub_failed");
    const paymentId = await createPayment({ userId: user.id, kind: "plan", amount: price.amount_thb, refType: "subscription", refId: sub.data[0].id, meta: { plan } });
    await admin.from("subscriptions").update({ payment_id: paymentId }).eq("id", sub.data[0].id).select("id");
    await audit({ by: user.id, action: "plan.request", entity: "payments", entityId: paymentId, detail: { plan } });
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

/** ปลดล็อกรายงานฮวงจุ้ยฉบับเต็ม: ใช้เครดิตแพ็กก่อน ไม่มี = สร้างรายการชำระ */
export async function startReportAction(listingId: string): Promise<PayStart> {
  try {
    const user = await needUser();
    if (!isUuid(listingId)) return { ok: false, code: "err_listing_notfound" };
    const price = await priceOf("fs_report");
    if (!price) return { ok: false, code: "err_price_off" };
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("id, status, deleted_at").eq("id", listingId).maybeSingle();
    if (!l || l.deleted_at || !["published", "reserved", "sold", "rented"].includes(l.status)) return { ok: false, code: "err_listing_notfound" };
    const { data: have } = await admin.from("report_unlocks").select("listing_id").eq("user_id", user.id).eq("listing_id", listingId).eq("kind", "report").maybeSingle();
    if (have) return { ok: true, done: true };
    const used = await admin.rpc("consume_report_credit", { p_user: user.id });
    if (used.error) throw used.error;
    if (used.data === true) {
      const ins = await admin.from("report_unlocks").insert({ user_id: user.id, listing_id: listingId, kind: "report", via: "credit" }).select("listing_id");
      if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("unlock_failed");
      await audit({ by: user.id, role: "customer", action: "payment.report_unlock", entity: "listings", entityId: listingId, detail: { via: "credit" } });
      revalidatePath("/p/[slug]/fengshui", "page");
      return { ok: true, done: true };
    }
    const paymentId = await createPayment({ userId: user.id, kind: "fs_report", amount: price.amount_thb, refType: "listing", refId: listingId });
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

export async function buyReportPackAction(): Promise<PayStart> {
  try {
    const user = await needUser();
    const price = await priceOf("fs_pack5");
    if (!price) return { ok: false, code: "err_price_off" };
    return { ok: true, paymentId: await createPayment({ userId: user.id, kind: "fs_pack", amount: price.amount_thb }) };
  } catch (e) { return fail(e); }
}

export async function cancelPaymentAction(id: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const up = await admin.from("payments").update({ status: "cancelled" }).eq("id", id).eq("user_id", user.id).eq("status", "awaiting_payment").select("id, kind");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_pay_state" };
    if (up.data[0].kind === "plan") await admin.from("subscriptions").update({ status: "cancelled" }).eq("payment_id", id).eq("status", "pending").select("id");
    revalidatePath("/payments");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function isStaffAction(): Promise<boolean> {
  try { return await isStaffUser((await needUser()).id); } catch { return false; }
}
void trackEvent;
