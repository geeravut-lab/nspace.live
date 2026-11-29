import type { TextLang } from "./text";
import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { CARD_SELECT, toCard } from "./server";
import { intParam } from "./format";
import { isIn, MODES, MODE_OFFERS, PROPERTY_TYPES, SOURCE_TYPES, type Mode, type PropertyType, type SourceType } from "./constants";
import { PROVINCES, isProvinceKey } from "@/lib/geo/provinces";
import type { CardData } from "./types";
import { attachMatch, fengShuiOn } from "@/lib/fengshui/match";

export type SearchParams = {
  mode: Mode | null; type: PropertyType | null; source: SourceType | null; province: string | null; q: string;
  min: number | null; max: number | null; beds: number | null; minMatch: number | null; sort: "new" | "price_asc" | "price_desc" | "match"; page: number; view: "list" | "map";
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** อ่านพารามิเตอร์ค้นหาจาก URL อย่างปลอดภัย — ค่าที่ไม่ถูกต้องถูกทิ้ง ไม่เชื่อค่าจากผู้ใช้ */
export function parseSearchParams(sp: Record<string, string | string[] | undefined>): SearchParams {
  const mode = one(sp.mode);
  const type = one(sp.type);
  const source = one(sp.source);
  const province = one(sp.province);
  const sort = one(sp.sort);
  return {
    mode: isIn(MODES, mode) ? mode : null,
    type: isIn(PROPERTY_TYPES, type) ? type : null,
    source: isIn(SOURCE_TYPES, source) ? source : null,
    province: isProvinceKey(province) ? province : null,
    q: one(sp.q).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80),
    min: intParam(sp.min, 0, 1e11),
    max: intParam(sp.max, 0, 1e11),
    beds: intParam(sp.beds, 0, 20),
    minMatch: intParam(sp.minmatch, 0, 100),
    sort: sort === "price_asc" || sort === "price_desc" || sort === "match" ? sort : "new",
    page: intParam(sp.page, 1, 1000) ?? 1,
    view: one(sp.view) === "map" ? "map" : "list",
  };
}

export const PAGE_SIZE = 12;
export const MAP_PAGE_SIZE = 60;

const escLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** คำค้นที่ตรงชื่อจังหวัด (ไทย/อังกฤษ) → กรองด้วยจังหวัด; คำอื่น → ค้นในชื่อ/ทำเล/โครงการ */
export function splitQuery(q: string): { provinces: string[]; terms: string[] } {
  const provinces: string[] = [];
  const terms: string[] = [];
  for (const raw of q.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const lower = raw.toLowerCase();
    const hit = PROVINCES.find((p) => p.th === raw || p.en.toLowerCase() === lower || p.key === lower.replace(/\s+/g, "_"));
    if (hit) provinces.push(hit.key);
    else terms.push(lower);
  }
  return { provinces, terms };
}

export const MATCH_CANDIDATES = 300;

export async function searchListings(sp: SearchParams, lang: TextLang, viewerId: string | null = null): Promise<{ items: CardData[]; total: number; pageSize: number }> {
  const pageSize = sp.view === "map" ? MAP_PAGE_SIZE : PAGE_SIZE;
  const sb = await supabaseServer();
  // listing_offers!inner: ต้องมีข้อเสนอที่ "มองเห็นได้" อย่างน้อยหนึ่งรายการ (RLS ซ่อนเช่าระยะสั้นที่ยังไม่ผ่านการตรวจใบอนุญาต)
  let q = sb.from("listings").select(CARD_SELECT.replace("listing_offers(", "listing_offers!inner("), { count: "exact" })
    .in("status", ["published", "reserved"]).is("deleted_at", null).eq("off_market", false).eq("listing_offers.active", true);
  if (sp.mode) q = q.in("listing_offers.offer_type", MODE_OFFERS[sp.mode] as string[]);
  if (sp.type) q = q.eq("property_type", sp.type);
  if (sp.source) q = q.eq("source_type", sp.source);
  const split = splitQuery(sp.q);
  const provinces = [...(sp.province ? [sp.province] : []), ...split.provinces];
  if (provinces.length) q = q.in("province", [...new Set(provinces)]);
  for (const term of split.terms) q = q.ilike("search_text", `%${escLike(term)}%`);
  if (sp.beds != null) q = q.gte("bedrooms", sp.beds);
  const priceCol = sp.mode === "rent" ? "min_rent_thb" : "min_sale_thb";
  if (sp.min != null) q = q.gte(priceCol, sp.min);
  if (sp.max != null) q = q.lte(priceCol, sp.max);
  const byMatch = (sp.sort === "match" || sp.minMatch != null) && (await fengShuiOn());
  if (byMatch) q = q.order("published_at", { ascending: false, nullsFirst: false });
  else if (sp.sort === "price_asc") q = q.order(priceCol, { ascending: true, nullsFirst: false });
  else if (sp.sort === "price_desc") q = q.order(priceCol, { ascending: false, nullsFirst: false });
  else q = q.order("boost_until", { ascending: false, nullsFirst: false }).order("published_at", { ascending: false, nullsFirst: false });
  q = q.order("id");
  const from = (sp.page - 1) * pageSize;
  // เรียง/กรองตามคะแนนฮวงจุ้ย: คำนวณฝั่ง server กับผู้สมัครไม่เกิน MATCH_CANDIDATES รายการล่าสุด แล้วค่อยแบ่งหน้า
  const { data, count, error } = byMatch ? await q.range(0, MATCH_CANDIDATES - 1) : await q.range(from, from + pageSize - 1);
  if (error) {
    console.error("[search] failed:", error.code, error.message);
    return { items: [], total: 0, pageSize };
  }
  const cards = ((data ?? []) as unknown as Parameters<typeof toCard>[0][]).map((r) => toCard(r, lang));
  if (byMatch) {
    const withMatch = await attachMatch(cards, viewerId);
    const kept = withMatch
      .filter((c) => (sp.minMatch == null ? true : (c.match?.score ?? -1) >= sp.minMatch))
      .sort((a, b) => (sp.sort === "match" ? (b.match?.score ?? -1) - (a.match?.score ?? -1) : 0));
    return { items: kept.slice(from, from + pageSize), total: kept.length, pageSize };
  }
  return { items: await attachMatch(cards, viewerId), total: count ?? 0, pageSize };
}

export function searchHref(sp: Partial<SearchParams>, over: Partial<Record<keyof SearchParams, string | number | null>> = {}): string {
  const merged: Record<string, string | number | null | undefined> = { ...sp, ...over };
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) {
    if (v == null || v === "" || (k === "page" && Number(v) === 1) || (k === "sort" && v === "new") || (k === "view" && v === "list")) continue;
    u.set(k === "minMatch" ? "minmatch" : k, String(v));
  }
  const s = u.toString();
  return s ? `/search?${s}` : "/search";
}
