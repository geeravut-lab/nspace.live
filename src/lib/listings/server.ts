import { pickText, type TextLang } from "./text";
import "server-only";
import { cache } from "react";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { loadFlags } from "@/lib/flags/server";
import { loadSettings } from "@/lib/settings/server";
import { parseLegal, type LegalConfig } from "./legal";
import type { Actor } from "./status";
import type { CardData, ListingRow, MediaRow, OfferRow, PrivateRow } from "./types";
import type { User } from "@supabase/supabase-js";

export const MEDIA_BUCKET = "listing-media";
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path}`;
}

export const loadLegal = async (fresh = false): Promise<LegalConfig> => parseLegal((await loadSettings({ fresh })).legal);

export const isStaffUser = cache(async (userId: string): Promise<boolean> => {
  if (await isAdminUser(userId)) return true;
  const { data } = await supabaseAdmin().from("profiles").select("roles").eq("id", userId).maybeSingle();
  return Boolean(data?.roles?.includes("staff"));
});

/**
 * ใครลงประกาศได้ (ตัดสินที่ server ทุกครั้ง — ซ่อนปุ่มไม่ใช่การปิดฟีเจอร์)
 * แอดมิน/ทีมงานลงได้เสมอ · เจ้าของ/นายหน้าต้องมีบทบาท และแอดมินยังไม่ปิดสวิตช์ของบทบาทนั้น
 */
export async function listingPermission(user: User): Promise<{ ok: true; actor: Actor } | { ok: false; code: string }> {
  if (await isStaffUser(user.id)) return { ok: true, actor: "staff" };
  const { data } = await supabaseAdmin().from("profiles").select("roles").eq("id", user.id).maybeSingle();
  const roles: string[] = data?.roles ?? [];
  const flags = await loadFlags({ fresh: true });
  const asOwner = roles.includes("owner");
  const asAgent = roles.includes("agent");
  if (!asOwner && !asAgent) return { ok: false, code: "err_listing_role" };
  if ((asOwner && flags.listing_by_owner) || (asAgent && flags.listing_by_agent)) return { ok: true, actor: "owner" };
  return { ok: false, code: "err_listing_disabled" };
}

/** โหลดประกาศสำหรับผู้กระทำ: เจ้าของของประกาศ หรือทีมงาน; ไม่ใช่ = null (หน้าเว็บตอบ 404) */
export async function loadListingForActor(id: string, user: User): Promise<{ listing: ListingRow; actor: Actor } | null> {
  if (!UUID_RE.test(id)) return null;
  const { data } = await supabaseAdmin().from("listings").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const listing = data as unknown as ListingRow;
  if (listing.owner_id === user.id) return { listing, actor: (await isStaffUser(user.id)) ? "staff" : "owner" };
  if (await isStaffUser(user.id)) return { listing, actor: "staff" };
  return null;
}

export async function loadEditorBundle(id: string, user: User) {
  const found = await loadListingForActor(id, user);
  if (!found) return null;
  const admin = supabaseAdmin();
  const [priv, offers, media] = await Promise.all([
    admin.from("listing_private").select("*").eq("listing_id", id).maybeSingle(),
    admin.from("listing_offers").select("*").eq("listing_id", id).order("created_at"),
    admin.from("listing_media").select("*").eq("listing_id", id).order("sort_order"),
  ]);
  return {
    ...found,
    private: (priv.data ?? null) as PrivateRow | null,
    offers: (offers.data ?? []) as unknown as OfferRow[],
    media: (media.data ?? []) as unknown as MediaRow[],
  };
}

type RawCard = Omit<ListingRow, "lat" | "lng"> & {
  boost_until?: string | null;
  lat: number | null; lng: number | null;
  listing_offers?: { offer_type: OfferRow["offer_type"]; price_thb: number; price_unit: OfferRow["price_unit"]; negotiable: boolean }[];
  listing_media?: Pick<MediaRow, "storage_path" | "thumb_path" | "is_cover" | "sort_order" | "kind">[];
};

export const CARD_SELECT =
  "id,slug,title_th,title_en,title_zh,province,district,property_type,source_type,status,bedrooms,bathrooms,usable_area_sqm,land_area_sqw,lat,lng,published_at,updated_at,legal_flags,boost_until," +
  "listing_offers(offer_type,price_thb,price_unit,negotiable),listing_media(storage_path,thumb_path,is_cover,sort_order,kind)";

export function toCard(r: RawCard, lang: TextLang): CardData {
  const imgs = (r.listing_media ?? []).filter((m) => m.kind === "image").sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order);
  const cover = imgs[0];
  const title = pickText({ th: r.title_th, en: r.title_en, zh: r.title_zh }, lang);
  return {
    id: r.id, slug: r.slug, title, province: r.province, district: r.district,
    property_type: r.property_type, source_type: r.source_type, status: r.status,
    bedrooms: r.bedrooms, bathrooms: r.bathrooms, usable_area_sqm: r.usable_area_sqm, land_area_sqw: r.land_area_sqw,
    lat: r.lat, lng: r.lng,
    cover: mediaUrl(cover?.thumb_path ?? cover?.storage_path), imageCount: imgs.length,
    offers: (r.listing_offers ?? []).map((o) => ({ ...o, price_thb: Number(o.price_thb) })),
    published_at: r.published_at, updated_at: r.updated_at, legal_flags: r.legal_flags,
    featured: Boolean(r.boost_until && new Date(r.boost_until).getTime() > Date.now()),
  };
}

/** การ์ดจากรหัส (เปรียบเทียบ / ดูล่าสุด / รายการโปรด) — ผ่าน RLS จึงได้เฉพาะที่เปิดเผยแล้ว */
export async function getCardsByIds(ids: string[], lang: TextLang): Promise<CardData[]> {
  const clean = [...new Set(ids.filter((i) => UUID_RE.test(i)))].slice(0, 40);
  if (!clean.length) return [];
  const { data, error } = await (await supabaseServer()).from("listings").select(CARD_SELECT).in("id", clean).in("status", ["published", "reserved", "sold", "rented"]).is("deleted_at", null);
  if (error) {
    console.error("[listings] cards failed:", error.code, error.message);
    return [];
  }
  const map = new Map((data as unknown as RawCard[]).map((r) => [r.id, toCard(r, lang)]));
  return clean.map((id) => map.get(id)).filter(Boolean) as CardData[];
}

export const getViewerId = cache(async () => (await getUser())?.id ?? null);
