import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadSettings } from "@/lib/settings/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { BOOST_CODES, isBoostCode, isPlanKey, nextBoostEnd, PACK_CREDITS, planEnd, PLANS, type PayKind } from "./rules";

export type PriceRow = { code: string; label_th: string; label_en: string; amount_thb: number; unit: string; active: boolean };

export async function loadPrices(): Promise<Record<string, PriceRow>> {
  const { data } = await supabaseAdmin().from("price_list").select("code, label_th, label_en, amount_thb, unit, active");
  return Object.fromEntries(((data ?? []) as PriceRow[]).map((r) => [r.code, { ...r, amount_thb: Number(r.amount_thb) }]));
}
export async function priceOf(code: string): Promise<PriceRow | null> {
  const p = (await loadPrices())[code];
  return p && p.active ? p : null;
}

export async function loadPaymentTarget(): Promise<{ promptpay: string; accountName: string }> {
  const { data } = await supabaseAdmin().from("platform_settings").select("payment").eq("id", 1).maybeSingle();
  const p = (data?.payment ?? {}) as { promptpay_id?: string; account_name?: string };
  return { promptpay: String(p.promptpay_id ?? ""), accountName: String(p.account_name ?? "") };
}
void loadSettings;

export type NewPayment = { userId: string; kind: PayKind; amount: number; refType?: string; refId?: string; meta?: Record<string, unknown> };
export async function createPayment(p: NewPayment): Promise<string> {
  const ins = await supabaseAdmin().from("payments").insert({ user_id: p.userId, kind: p.kind, amount_thb: p.amount, ref_type: p.refType ?? null, ref_id: p.refId ?? null, meta: p.meta ?? {} }).select("id");
  if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("payment_create_failed");
  await trackEvent("payment_created", p.userId, p.kind);
  return ins.data[0].id as string;
}

type PaymentRow = { id: string; user_id: string; kind: PayKind; ref_type: string | null; ref_id: string | null; amount_thb: number; meta: Record<string, unknown> };

/** สิ่งที่ต้องเกิดเมื่ออนุมัติการชำระ — เรียกครั้งเดียวหลังเปลี่ยนสถานะ awaiting_review→approved สำเร็จ (idempotent ตามตารางปลายทาง) */
export async function fulfilPayment(p: PaymentRow): Promise<void> {
  const admin = supabaseAdmin();
  const now = Date.now();
  switch (p.kind) {
    case "boost": {
      const code = String(p.meta.code ?? "");
      if (!isBoostCode(code) || !p.ref_id) throw new Error("boost_bad_ref");
      await startBoost(p.ref_id, p.user_id, BOOST_CODES[code], "payment", p.id);
      break;
    }
    case "plan": {
      const plan = String(p.meta.plan ?? "");
      if (!isPlanKey(plan)) throw new Error("plan_bad_ref");
      const def = PLANS[plan];
      const { data: cur } = await admin.from("subscriptions").select("ends_at").eq("user_id", p.user_id).eq("status", "active").order("ends_at", { ascending: false }).limit(1);
      const ends = planEnd(now, def.days, cur?.[0]?.ends_at ?? null);
      const up = await admin.from("subscriptions").update({ status: "active", starts_at: new Date(now).toISOString(), ends_at: new Date(ends).toISOString(), boost_credits: def.boostCredits, off_market_allowed: def.offMarket }).eq("payment_id", p.id).select("id");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("plan_activate_failed");
      await trackEvent("plan_started", p.user_id, plan);
      break;
    }
    case "fs_report": {
      if (!p.ref_id) throw new Error("report_bad_ref");
      const ins = await admin.from("report_unlocks").upsert({ user_id: p.user_id, listing_id: p.ref_id, kind: "report", via: "payment", payment_id: p.id }, { onConflict: "user_id,listing_id,kind", ignoreDuplicates: true }).select("listing_id");
      if (ins.error) throw ins.error;
      break;
    }
    case "fs_pack": {
      const { data: cur } = await admin.from("report_credits").select("credits").eq("user_id", p.user_id).maybeSingle();
      const up = await admin.from("report_credits").upsert({ user_id: p.user_id, credits: (cur?.credits ?? 0) + PACK_CREDITS, updated_at: new Date(now).toISOString() }, { onConflict: "user_id" }).select("user_id");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("credit_failed");
      break;
    }
    case "expert": {
      if (!p.ref_id) throw new Error("expert_bad_ref");
      const up = await admin.from("consultations").update({ status: "confirmed" }).eq("id", p.ref_id).eq("status", "requested").select("id, expert_id");
      if (up.error) throw up.error;
      if (up.data?.[0]) await notifyUser(up.data[0].expert_id, { kind: "consult_confirmed", href: "/expert", dedupeKey: `cc:${p.ref_id}` });
      break;
    }
    case "service": {
      const { fulfilServicePayment } = await import("@/lib/services/server");
      await fulfilServicePayment(p);
      break;
    }
    case "commission": {
      const { fulfilCommissionPayment } = await import("@/lib/deals/server");
      await fulfilCommissionPayment(p);
      break;
    }
    case "rent": {
      if (!p.ref_id) throw new Error("rent_bad_ref");
      const up = await admin.from("rent_invoices").update({ status: "paid", paid_at: new Date(now).toISOString(), payment_id: p.id }).eq("id", p.ref_id).in("status", ["issued", "awaiting_review"]).select("id, contract_id");
      if (up.error) throw up.error;
      if (up.data?.[0]) {
        const { data: c } = await admin.from("contracts").select("owner_id").eq("id", up.data[0].contract_id).maybeSingle();
        if (c) await notifyUser(c.owner_id, { kind: "rent_paid", href: "/contracts", dedupeKey: `rp:${p.ref_id}` });
        await trackEvent("invoice_paid", p.user_id);
      }
      break;
    }
  }
}

export async function startBoost(listingId: string, ownerId: string, days: number, via: "payment" | "plan_credit", paymentId: string | null): Promise<void> {
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("id, owner_id, boost_until").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== ownerId) throw new Error("err_listing_notfound");
  const { startsAt, endsAt } = nextBoostEnd(Date.now(), l.boost_until, days);
  const ins = await admin.from("boosts").insert({ listing_id: listingId, owner_id: ownerId, payment_id: paymentId, via, days, starts_at: new Date(startsAt).toISOString(), ends_at: new Date(endsAt).toISOString() }).select("id");
  if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("boost_failed");
  const up = await admin.from("listings").update({ boost_until: new Date(endsAt).toISOString() }).eq("id", listingId).select("id");
  if (up.error || up.data?.length !== 1) throw up.error ?? new Error("boost_apply_failed");
  await trackEvent("boost_started", ownerId, via);
}

/** รายงานฮวงจุ้ยฉบับเต็ม: ฟรีเมื่อราคาปิดอยู่ / เจ้าของประกาศ / เจ้าหน้าที่ / ปลดล็อกแล้ว */
export async function reportAccess(userId: string | null, listingId: string, ownerId: string, isStaff: boolean): Promise<{ locked: boolean; price: number | null; credits: number }> {
  const price = await priceOf("fs_report");
  if (!price) return { locked: false, price: null, credits: 0 };
  if (userId && (userId === ownerId || isStaff)) return { locked: false, price: price.amount_thb, credits: 0 };
  if (!userId) return { locked: true, price: price.amount_thb, credits: 0 };
  const admin = supabaseAdmin();
  const [{ data: u }, { data: c }] = await Promise.all([
    admin.from("report_unlocks").select("listing_id").eq("user_id", userId).eq("listing_id", listingId).eq("kind", "report").maybeSingle(),
    admin.from("report_credits").select("credits").eq("user_id", userId).maybeSingle(),
  ]);
  return { locked: !u, price: price.amount_thb, credits: c?.credits ?? 0 };
}

/** แพ็กเกจนายหน้าที่ยังใช้งาน */
export async function activePlan(userId: string): Promise<{ id: string; plan: string; boost_credits: number; off_market_allowed: boolean; ends_at: string } | null> {
  const { data } = await supabaseAdmin().from("subscriptions").select("id, plan, boost_credits, off_market_allowed, ends_at").eq("user_id", userId).eq("status", "active").gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1);
  return (data?.[0] as { id: string; plan: string; boost_credits: number; off_market_allowed: boolean; ends_at: string } | undefined) ?? null;
}
