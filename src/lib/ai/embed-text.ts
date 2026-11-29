// ข้อความที่ใช้ทำเวกเตอร์ของประกาศ (pure) — เฉพาะข้อมูลสาธารณะที่แสดงบนหน้าประกาศ: ไม่มีชื่อ/เบอร์/อีเมลเจ้าของ ไม่มีที่อยู่ละเอียด
import { createHash } from "node:crypto";

export type EmbedListing = {
  title_th: string | null; title_en: string | null; title_zh?: string | null;
  description_th: string | null; description_en: string | null; description_zh?: string | null;
  property_type: string; province: string | null; district: string | null; bedrooms: number | null; usable_area_sqm: number | null;
  amenities?: string[] | null; offers?: { offer_type: string; price_thb: number }[];
};

const clip = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function listingEmbeddingText(l: EmbedListing): string {
  const parts = [
    clip(l.title_th, 140), clip(l.title_en, 140), clip(l.title_zh, 140),
    `type:${l.property_type}`, l.province ? `province:${l.province}` : "", clip(l.district, 80),
    l.bedrooms != null ? `bedrooms:${l.bedrooms}` : "", l.usable_area_sqm != null ? `area_sqm:${l.usable_area_sqm}` : "",
    (l.offers ?? []).map((o) => `${o.offer_type}:${Math.round(Number(o.price_thb))}`).join(" "),
    (l.amenities ?? []).slice(0, 20).join(" "),
    clip(l.description_th, 1200), clip(l.description_en, 1200), clip(l.description_zh, 600),
  ];
  return parts.filter(Boolean).join("\n").slice(0, 4000);
}
export const embeddingHash = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 32);

/** ใช้เฉพาะผลที่ใกล้เคียงจริง: คะแนนต้องถึงเกณฑ์ และไม่ห่างจากอันดับหนึ่งเกินช่วงที่กำหนด (กันแสดงของไม่เกี่ยวเมื่อไม่มีอะไรตรง) */
export function pickSemantic(rows: { id: string; score: number }[], opts: { min?: number; band?: number; max?: number } = {}): { id: string; score: number }[] {
  const min = opts.min ?? 0.5, band = opts.band ?? 0.12, max = opts.max ?? 5;
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  if (!sorted.length || sorted[0].score < min) return [];
  return sorted.filter((r) => r.score >= min && r.score >= sorted[0].score - band).slice(0, max);
}
