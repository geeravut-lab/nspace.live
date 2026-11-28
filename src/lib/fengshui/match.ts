import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { featureEnabled } from "@/lib/flags/server";
import { analyze, type FengShuiResult } from "./engine";
import type { MatchBadge } from "./badge";
import { hasFengShuiData, listingToInput, type FsListingRow } from "./match-input";
import { loadBuyerProfile } from "./profile";
import type { BuyerProfile } from "./profile-schema";

export type { MatchBadge };

const FS_COLS = "id, owner_id, status, deleted_at, property_type, facing_deg, facing_source, year_built, year_renovated, floor_number, land_shape, fs_flags, fs_flags_remedied";
const PUBLIC = new Set(["published", "reserved", "sold", "rented"]);
type Row = FsListingRow & { id: string; owner_id: string; status: string; deleted_at: string | null };

/** บริบทผู้ชม: โปรไฟล์ที่ถอดรหัสแล้ว เฉพาะเมื่อมีความยินยอมล่าสุด = ให้ — เรียกซ้ำใน request เดียวกันไม่ query ซ้ำ */
export const viewerContext = cache(async (userId: string | null): Promise<{ profile: BuyerProfile | null }> => {
  if (!userId) return { profile: null };
  const admin = supabaseAdmin();
  const { data } = await admin.from("consents").select("granted").eq("user_id", userId).eq("purpose", "feng_shui_profile").order("at", { ascending: false }).limit(1);
  if (!data?.[0]?.granted) return { profile: null };
  return { profile: await loadBuyerProfile(userId) };
});

export async function fengShuiOn(): Promise<boolean> {
  return featureEnabled("feng_shui");
}

async function loadRows(ids: string[], viewerId: string | null): Promise<{ rows: Row[]; houseNo: Map<string, string | null> }> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("listings").select(FS_COLS).in("id", ids);
  const rows = ((data ?? []) as Row[]).filter((r) => !r.deleted_at && (PUBLIC.has(r.status) || r.owner_id === viewerId));
  const { data: priv } = rows.length ? await admin.from("listing_private").select("listing_id, house_number").in("listing_id", rows.map((r) => r.id)) : { data: [] };
  return { rows, houseNo: new Map((priv ?? []).map((p) => [p.listing_id as string, (p.house_number as string | null) ?? null])) };
}

export function toBadge(r: FengShuiResult, personal: boolean): MatchBadge {
  return { score: r.score, grade: r.grade, personal, confidence: r.confidence, aspects: r.aspects };
}

/** คะแนนย่อสำหรับการ์ด/เปรียบเทียบ — คำนวณฝั่ง server ด้วยเอนจินในตัว (ไม่เรียก API ภายนอก) */
export async function matchBadges(ids: string[], viewerId: string | null): Promise<Map<string, MatchBadge>> {
  const out = new Map<string, MatchBadge>();
  const clean = [...new Set(ids)].slice(0, 300);
  if (!clean.length || !(await fengShuiOn())) return out;
  const [{ rows, houseNo }, { profile }] = await Promise.all([loadRows(clean, viewerId), viewerContext(viewerId)]);
  for (const r of rows) {
    if (!hasFengShuiData(r)) continue;
    out.set(r.id, toBadge(analyze(listingToInput(r, houseNo.get(r.id) ?? null, profile)), Boolean(profile)));
  }
  return out;
}

/** รายงานเต็มของประกาศเดียว — ตัดรายละเอียดเลขที่บ้านออก ยกเว้นเจ้าของ/ทีมงาน */
export async function matchReport(listingId: string, viewerId: string | null, opts: { revealUnit: boolean } = { revealUnit: false }) {
  if (!(await fengShuiOn())) return null;
  const [{ rows, houseNo }, { profile }] = await Promise.all([loadRows([listingId], viewerId), viewerContext(viewerId)]);
  const row = rows[0];
  if (!row) return null;
  const result = analyze(listingToInput(row, houseNo.get(row.id) ?? null, profile));
  if (!opts.revealUnit && result.numerology) result.numerology = { value: result.numerology.value, notes: [] };
  return { row, result, personal: Boolean(profile), hasData: hasFengShuiData(row), profile };
}

/** แนบคะแนนฮวงจุ้ยให้การ์ด (ถ้าฟีเจอร์เปิดและทรัพย์มีข้อมูล) */
export async function attachMatch<T extends { id: string; match?: MatchBadge }>(cards: T[], viewerId: string | null): Promise<T[]> {
  if (!cards.length) return cards;
  const badges = await matchBadges(cards.map((c) => c.id), viewerId);
  return cards.map((c) => (badges.has(c.id) ? { ...c, match: badges.get(c.id) } : c));
}
