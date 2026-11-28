// รูปแบบการแสดงผลของประกาศ — ฟังก์ชันบริสุทธิ์
import { MODE_OFFERS, type Mode, type OfferType, type PriceUnit } from "./constants";

export function formatThb(n: number, lang: "th" | "en" = "th"): string {
  return "฿" + Math.round(n).toLocaleString(lang === "th" ? "th-TH" : "en-US");
}

export type UnitLabels = Record<PriceUnit, string>;

export type PublicOffer = {
  offer_type: OfferType;
  price_thb: number;
  price_unit: PriceUnit;
  negotiable?: boolean;
};

/** "฿25,000 / เดือน" หรือ "฿4,290,000" */
export function priceLabel(o: Pick<PublicOffer, "price_thb" | "price_unit">, lang: "th" | "en", units: UnitLabels): string {
  const base = formatThb(Number(o.price_thb), lang);
  return o.price_unit === "total" ? base : `${base} / ${units[o.price_unit]}`;
}

const ORDER: OfferType[] = ["sale", "rent", "leasehold", "rent_to_own", "down_transfer", "rent_short", "best_offer", "sale_leaseback", "coliving", "land_lease", "parking", "space_hourly", "investor_wanted"];

/** ข้อเสนอที่ใช้เป็นราคาหลักบนการ์ด — ตามโหมดที่ค้นหา (ซื้อ/เช่า) ถ้าไม่ระบุใช้ลำดับมาตรฐาน */
export function pickDisplayOffer<T extends { offer_type: OfferType }>(offers: readonly T[], mode?: Mode | null): T | null {
  if (!offers.length) return null;
  const pool = mode ? offers.filter((o) => MODE_OFFERS[mode].includes(o.offer_type)) : offers;
  const list = pool.length ? pool : offers;
  return [...list].sort((a, b) => ORDER.indexOf(a.offer_type) - ORDER.indexOf(b.offer_type))[0];
}

export const SQW_TO_SQM = 4;
export function sqwToSqm(sqw: number): number {
  return sqw * SQW_TO_SQM;
}

/** ไร่-งาน-ตารางวา จากตารางวา (1 ไร่ = 400 ตร.ว., 1 งาน = 100 ตร.ว.) */
export function sqwToRaiNganWa(sqw: number): { rai: number; ngan: number; wa: number } {
  const rai = Math.floor(sqw / 400);
  const rest = sqw - rai * 400;
  const ngan = Math.floor(rest / 100);
  const wa = Math.round((rest - ngan * 100) * 10) / 10;
  return { rai, ngan, wa };
}

export function compassLabel(deg: number | null | undefined): "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW" | null {
  if (deg == null) return null;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** แปลงพารามิเตอร์ค้นหาจาก URL เป็นค่าที่ปลอดภัย (ไม่เชื่อค่าจากผู้ใช้) */
export function intParam(v: string | string[] | undefined, min: number, max: number): number | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (!s || !/^\d{1,12}$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}
