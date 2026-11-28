"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { featureEnabled } from "@/lib/flags/server";
import { notifyUser } from "@/lib/notify/server";
import { wishMatches, type Wish } from "@/lib/automation/rules";
import { isUuid } from "@/lib/engage/read-guard";
import { isProvinceKey } from "@/lib/geo/provinces";
import { PROPERTY_TYPES } from "@/lib/listings/constants";

export type R<T = object> = ({ ok: true } & T) | { ok: false; code: string };
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; if (m?.startsWith("err_")) return { ok: false, code: m }; console.error("[reverse]", m); return { ok: false, code: "err_unknown" }; };
async function needUser() { const u = await getUser(); if (!u) throw new Error("err_not_signed_in"); return u; }

const MAX_PER_LISTING_PER_DAY = 20;
const MAX_PER_OWNER_PER_DAY = 50;

// ───────────────────────── ผู้ซื้อ ─────────────────────────
export async function saveWishAction(i: { enabled: boolean; mode: string; provinces: string[]; propertyTypes: string[]; maxPrice: number | null; minBedrooms: number | null; minMatch: number | null; consent: boolean }): Promise<R> {
  try {
    const u = await needUser();
    if (!(await featureEnabled("feng_shui"))) { /* Reverse Matching ไม่ผูกกับฮวงจุ้ย — ตรวจเฉพาะเมื่อกำหนดคะแนนขั้นต่ำ */ }
    if (i.enabled && i.consent !== true) return { ok: false, code: "err_consent_required" };
    if (i.mode !== "buy" && i.mode !== "rent") return { ok: false, code: "err_unknown" };
    const provinces = [...new Set((i.provinces ?? []).filter(isProvinceKey))].slice(0, 10);
    const types = [...new Set((i.propertyTypes ?? []).filter((x) => (PROPERTY_TYPES as readonly string[]).includes(x)))];
    const maxPrice = i.maxPrice == null ? null : Number(i.maxPrice);
    if (maxPrice != null && !(maxPrice > 0 && maxPrice < 1e11)) return { ok: false, code: "err_offer_amount" };
    const beds = i.minBedrooms == null ? null : Math.trunc(Number(i.minBedrooms));
    const minMatch = i.minMatch == null ? null : Math.trunc(Number(i.minMatch));
    if ((beds != null && !(beds >= 0 && beds <= 20)) || (minMatch != null && !(minMatch >= 0 && minMatch <= 100))) return { ok: false, code: "err_unknown" };
    const { data, error } = await supabaseAdmin().from("buyer_wishes").upsert({
      user_id: u.id, enabled: Boolean(i.enabled), mode: i.mode, provinces, property_types: types, max_price_thb: maxPrice, min_bedrooms: beds, min_match: minMatch,
      consented_at: i.enabled ? new Date().toISOString() : null,
    }, { onConflict: "user_id" }).select("user_id");
    if (error || data?.length !== 1) throw error ?? new Error("wish_failed");
    await audit({ by: u.id, role: "customer", action: "listing.wish_save", entity: "buyer_wishes", entityId: u.id, detail: { enabled: Boolean(i.enabled) } });
    revalidatePath("/match");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ผู้ซื้อลบความต้องการทั้งหมด (PDPA) */
export async function deleteWishAction(): Promise<R> {
  try {
    const u = await needUser();
    const { error } = await supabaseAdmin().from("buyer_wishes").delete().eq("user_id", u.id);
    if (error) throw error;
    revalidatePath("/match");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ผู้ซื้อปิด/บล็อกข้อเสนอ: dismiss = ซ่อนรายการนั้น; block = ไม่รับจากเจ้าของคนนี้อีก */
export async function respondReverseOfferAction(id: string, action: "dismiss" | "block"): Promise<R> {
  try {
    const u = await needUser();
    if (!isUuid(id) || (action !== "dismiss" && action !== "block")) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: ro } = await admin.from("reverse_offers").select("id, owner_id").eq("id", id).eq("buyer_id", u.id).maybeSingle();
    if (!ro) return { ok: false, code: "err_unknown" };
    const status = action === "block" ? "blocked" : "dismissed";
    const q = action === "block" ? admin.from("reverse_offers").update({ status }).eq("buyer_id", u.id).eq("owner_id", ro.owner_id) : admin.from("reverse_offers").update({ status }).eq("id", id).eq("buyer_id", u.id);
    const { error } = await q.select("id");
    if (error) throw error;
    revalidatePath("/match");
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── เจ้าของ ─────────────────────────
type Row = { id: string; slug: string; province: string | null; property_type: string; bedrooms: number | null; title_th: string | null; title_en: string | null; listing_offers: { offer_type: string; price_thb: number; active: boolean }[] };
async function ownListing(ownerId: string, listingId: string): Promise<Row> {
  if (!isUuid(listingId)) throw new Error("err_listing_notfound");
  const { data } = await supabaseAdmin().from("listings")
    .select("id, slug, province, property_type, bedrooms, title_th, title_en, listing_offers(offer_type, price_thb, active)")
    .eq("id", listingId).eq("owner_id", ownerId).eq("status", "published").is("deleted_at", null).maybeSingle();
  if (!data) throw new Error("err_listing_notfound");
  return data as unknown as Row;
}
/** ผู้ซื้อที่เปิด Reverse Matching และตรงเงื่อนไข (ยกเว้นเจ้าของเอง/ผู้ที่บล็อกเจ้าของนี้/ที่ส่งไปแล้ว) — คืนเฉพาะ user_id สำหรับใช้ใน server เท่านั้น */
async function matchingBuyers(ownerId: string, l: Row): Promise<string[]> {
  const admin = supabaseAdmin();
  const { data: wishes } = await admin.from("buyer_wishes").select("user_id, mode, provinces, property_types, max_price_thb, min_bedrooms").eq("enabled", true).limit(2000);
  const { data: sent } = await admin.from("reverse_offers").select("buyer_id, status, owner_id, listing_id").or(`listing_id.eq.${l.id},owner_id.eq.${ownerId}`);
  const skip = new Set((sent ?? []).filter((r) => r.listing_id === l.id || r.status === "blocked").map((r) => r.buyer_id as string));
  const offers = (l.listing_offers ?? []).filter((o) => o.active).map((o) => ({ offer_type: o.offer_type, price_thb: Number(o.price_thb) }));
  return (wishes ?? []).filter((w) => w.user_id !== ownerId && !skip.has(w.user_id) && wishMatches({ mode: w.mode, provinces: w.provinces ?? [], property_types: w.property_types ?? [], max_price_thb: w.max_price_thb == null ? null : Number(w.max_price_thb), min_bedrooms: w.min_bedrooms } as Wish, { province: l.province, property_type: l.property_type, bedrooms: l.bedrooms, offers })).map((w) => w.user_id as string);
}

/** จำนวนผู้ซื้อที่ตรง (นับเท่านั้น — เจ้าของไม่เห็นตัวตน) */
export async function countMatchingBuyersAction(listingId: string): Promise<R<{ count: number }>> {
  try {
    const u = await needUser();
    const l = await ownListing(u.id, listingId);
    return { ok: true, count: (await matchingBuyers(u.id, l)).length };
  } catch (e) { return fail(e); }
}

/** ส่งข้อเสนอทรัพย์ให้ผู้ซื้อที่ตรงเงื่อนไข: จำกัดต่อประกาศ/ต่อเจ้าของต่อวัน · แจ้งเตือนในแอป(+LINE ถ้าเปิดรับ) · เจ้าของไม่รู้ตัวตนผู้ซื้อ */
export async function sendReverseOffersAction(listingId: string): Promise<R<{ sent: number }>> {
  try {
    const u = await needUser();
    const l = await ownListing(u.id, listingId);
    const admin = supabaseAdmin();
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const [{ count: perListing }, { count: perOwner }] = await Promise.all([
      admin.from("reverse_offers").select("id", { count: "exact", head: true }).eq("listing_id", l.id).gte("created_at", since),
      admin.from("reverse_offers").select("id", { count: "exact", head: true }).eq("owner_id", u.id).gte("created_at", since),
    ]);
    const room = Math.min(MAX_PER_LISTING_PER_DAY - (perListing ?? 0), MAX_PER_OWNER_PER_DAY - (perOwner ?? 0));
    if (room <= 0) return { ok: false, code: "err_reverse_limit" };
    const buyers = (await matchingBuyers(u.id, l)).slice(0, room);
    let sent = 0;
    for (const b of buyers) {
      const ins = await admin.from("reverse_offers").insert({ listing_id: l.id, buyer_id: b, owner_id: u.id }).select("id");
      if (ins.error?.code === "23505") continue;
      if (ins.error) throw ins.error;
      await notifyUser(b, { kind: "reverse_offer", href: `/p/${l.slug}`, data: { title: l.title_th || l.title_en || l.slug }, dedupeKey: `ro:${l.id}` });
      sent++;
    }
    await audit({ by: u.id, role: "owner", action: "listing.reverse_send", entity: "listings", entityId: l.id, detail: { sent } });
    revalidatePath("/owner/reverse");
    return { ok: true, sent };
  } catch (e) { return fail(e); }
}
