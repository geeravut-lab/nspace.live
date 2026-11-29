import type { TextLang } from "./text";
import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { CARD_SELECT, mediaUrl, toCard } from "./server";
import type { CardData, ListingRow, MediaRow, OfferRow } from "./types";

export type Detail = { listing: ListingRow; offers: OfferRow[]; media: MediaRow[]; history: { offer_type: string; price_thb: number; at: string }[] };

/** หน้าทรัพย์ — อ่านผ่าน RLS: สาธารณะเห็นเฉพาะที่เผยแพร่แล้ว; เจ้าของ/ทีมงานเห็นร่างของตัวเองได้ */
export async function getListingBySlug(slug: string): Promise<Detail | null> {
  if (!/^[a-z0-9][a-z0-9-]{4,80}$/.test(slug)) return null;
  const sb = await supabaseServer();
  const { data: listing } = await sb.from("listings").select("*").eq("slug", slug).maybeSingle();
  if (!listing) return null;
  const id = listing.id as string;
  const [offers, media, history] = await Promise.all([
    sb.from("listing_offers").select("*").eq("listing_id", id).eq("active", true).order("created_at"),
    sb.from("listing_media").select("*").eq("listing_id", id).order("sort_order"),
    sb.from("listing_price_history").select("offer_type, price_thb, at").eq("listing_id", id).order("at", { ascending: false }).limit(20),
  ]);
  return {
    listing: listing as unknown as ListingRow,
    offers: (offers.data ?? []).map((o) => ({ ...o, price_thb: Number(o.price_thb) })) as unknown as OfferRow[],
    media: (media.data ?? []) as unknown as MediaRow[],
    history: (history.data ?? []).map((h) => ({ ...h, price_thb: Number(h.price_thb) })),
  };
}

/** ราคาลดลงภายใน 90 วัน เทียบราคาก่อนหน้าของข้อเสนอเดียวกัน */
export function priceDrop(history: Detail["history"], offerType: string, current: number): { from: number; pct: number } | null {
  const rows = history.filter((h) => h.offer_type === offerType).sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const prev = rows.find((h) => h.price_thb !== current);
  if (!prev || prev.price_thb <= current) return null;
  if (Date.now() - new Date(rows[0].at).getTime() > 90 * 86_400_000) return null;
  return { from: prev.price_thb, pct: Math.round(((prev.price_thb - current) / prev.price_thb) * 100) };
}

export async function getSimilar(listing: ListingRow, lang: TextLang): Promise<CardData[]> {
  if (!listing.province) return [];
  const { data } = await (await supabaseServer())
    .from("listings").select(CARD_SELECT.replace("listing_offers(", "listing_offers!inner("))
    .in("status", ["published", "reserved"]).eq("off_market", false).is("deleted_at", null).eq("province", listing.province).eq("property_type", listing.property_type)
    .neq("id", listing.id).order("published_at", { ascending: false }).limit(3);
  return ((data ?? []) as unknown as Parameters<typeof toCard>[0][]).map((r) => toCard(r, lang));
}

export const imageUrls = (media: MediaRow[]) =>
  media
    .filter((m) => (m.kind === "image" || m.kind === "floorplan") && m.storage_path)
    .sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order)
    .map((m) => ({ full: mediaUrl(m.storage_path)!, thumb: mediaUrl(m.thumb_path ?? m.storage_path)!, kind: m.kind as "image" | "floorplan" }));
