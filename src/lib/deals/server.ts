import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/notify/server";
import { parseDealSettings, type DealSettings } from "./rules";

export const DEAL_BUCKET = "deal-evidence";
export const MAX_EVIDENCE = 6;
export const MAX_EVIDENCE_BYTES = 6 * 1024 * 1024;

/** ตั้งค่าค่านายหน้า — ทนช่วง migration ยังไม่ขึ้น (ใช้ค่าตั้งต้น) */
export async function loadDealSettings(): Promise<DealSettings> {
  try {
    const { data, error } = await supabaseAdmin().from("deal_settings").select("*").eq("id", 1).maybeSingle();
    if (error) return parseDealSettings(null);
    return parseDealSettings(data as Record<string, unknown> | null);
  } catch { return parseDealSettings(null); }
}

/** snapshot หลักฐานการชี้ช่อง ณ วันเปิดดีล: วัน/จำนวนของแชต นัดชม ข้อเสนอราคา ที่ผู้ซื้อรายนี้ทำผ่านระบบ — ใช้ยืนยันว่า NSpace เป็นผู้ชี้ช่อง */
export async function buildEvidence(listingId: string, buyerId: string): Promise<Record<string, unknown>> {
  const admin = supabaseAdmin();
  const [conv, view, offer, lead] = await Promise.all([
    admin.from("conversations").select("created_at").eq("listing_id", listingId).eq("buyer_id", buyerId).maybeSingle(),
    admin.from("viewings").select("starts_at, status").eq("listing_id", listingId).eq("requester_id", buyerId).order("starts_at", { ascending: true }).limit(20),
    admin.from("price_offers").select("created_at, status").eq("listing_id", listingId).eq("buyer_id", buyerId).order("created_at", { ascending: true }).limit(20),
    admin.from("leads").select("created_at, source").eq("listing_id", listingId).eq("buyer_id", buyerId).maybeSingle(),
  ]);
  const day = (s?: string | null) => (s ? String(s).slice(0, 10) : null);
  const views = view.data ?? [];
  const offers = offer.data ?? [];
  return {
    lead_at: day(lead.data?.created_at), lead_source: lead.data?.source ?? null,
    chat_at: day(conv.data?.created_at),
    viewings: views.length, viewing_first: day(views[0]?.starts_at), viewings_done: views.filter((v) => v.status === "completed").length,
    offers: offers.length, offer_first: day(offers[0]?.created_at), offers_accepted: offers.filter((o) => o.status === "accepted").length,
  };
}

/** ผลของการอนุมัติสลิปค่านายหน้า: ดีล invoiced → paid (idempotent) */
export async function fulfilCommissionPayment(p: { id: string; user_id: string; ref_id: string | null }): Promise<void> {
  if (!p.ref_id) throw new Error("commission_bad_ref");
  const admin = supabaseAdmin();
  const up = await admin.from("deals").update({ status: "paid" }).eq("id", p.ref_id).eq("payment_id", p.id).eq("status", "invoiced").select("id, buyer_id");
  if (up.error) throw up.error;
  if (up.data?.[0]) {
    await notifyUser(p.user_id, { kind: "deal_paid", href: `/deals/${p.ref_id}`, dedupeKey: `dp:${p.ref_id}` });
    return;
  }
  const { data: d } = await admin.from("deals").select("status, payment_id").eq("id", p.ref_id).maybeSingle();
  if (!d || d.payment_id !== p.id || d.status !== "paid") throw new Error("commission_apply_failed");
}
