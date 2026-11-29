// ตัวแยกเงื่อนไขค้นหาจากข้อความด้วยกฎ (pure) — ใช้เป็น "ความจริงชั้นแรก" ก่อนเชื่อผลของโมเดล และใช้ต่อได้เมื่อ AI ใช้ไม่ได้
// เหตุผล: โมเดลมักใส่ 0 แทน "ไม่ระบุ" และเดาซื้อ/เช่าเอง ทำให้ค้นด้วยงบ 0 บาทแล้วไม่พบอะไรเลย
import { PROVINCES, isProvinceKey } from "@/lib/geo/provinces";

export type RuleFilters = { mode: "buy" | "rent" | null; province: string | null; type: string | null; min: number | null; max: number | null; beds: number | null };

const SPECIFIC_TYPES: [string, RegExp][] = [
  ["twin_house", /บ้านแฝด|twin\s*house/i],
  ["pool_villa", /พูล\s*วิลล่า|pool\s*villa|วิลล่า|villa/i],
  ["townhouse", /ทาวน์\s*(?:เฮ้?าส์|โฮม)|town\s*(?:house|home)/i],
  ["condo", /คอนโด|condo/i],
  ["shophouse", /ตึกแถว|อาคารพาณิชย์|shop\s*house/i],
  ["office", /สำนักงาน|ออฟฟิศ|office/i],
  ["retail", /ร้านค้า|ค้าปลีก|retail/i],
  ["warehouse", /โกดัง|คลังสินค้า|warehouse/i],
  ["factory", /โรงงาน|factory/i],
  ["hotel", /โรงแรม|รีสอร์[ทต]|hotel|resort/i],
  ["land", /ที่ดิน|\bland\b/i],
];
const HOUSE = /บ้านเดี่ยว|บ้าน|\bhouse\b|\bhome\b/i;

export function typeFromText(text: string): string | null {
  let best: { t: string; i: number } | null = null;
  for (const [t, re] of SPECIFIC_TYPES) { const m = re.exec(text); if (m && (!best || m.index < best.i)) best = { t, i: m.index }; }
  if (best) return best.t;
  return HOUSE.test(text) ? "house" : null;
}

const ALIASES: [RegExp, string][] = [
  [/กทม|กรุงเทพ|bkk/i, "bangkok"], [/โคราช/, "nakhon_ratchasima"], [/อยุธยา/, "phra_nakhon_si_ayutthaya"], [/พัทยา|pattaya/i, "chon_buri"],
  [/หัวหิน|hua\s*hin/i, "prachuap_khiri_khan"], [/สมุย/, "surat_thani"], [/พะงัน|เกาะเต่า/, "surat_thani"], [/หาดใหญ่/, "songkhla"],
];
const BY_LEN = [...PROVINCES].sort((a, b) => b.th.length - a.th.length);
export function provinceFromText(text: string): string | null {
  for (const p of BY_LEN) {
    if (p.th.length <= 4) { // ชื่อสั้น (ตาก น่าน ตรัง) ชนกับคำอื่นง่าย — ต้องมีคำว่าจังหวัด/จ. นำหน้า หรือเป็นคำเดี่ยว
      if (new RegExp(`(?:จังหวัด|จ\\.)\\s*${p.th}|(?:^|\\s)${p.th}(?:\\s|$)`).test(text)) return p.key;
    } else if (text.includes(p.th)) return p.key;
    const en = new RegExp(`\\b${p.en.replace(/ /g, "\\s*")}\\b`, "i");
    if (en.test(text)) return p.key;
  }
  for (const [re, key] of ALIASES) if (re.test(text) && isProvinceKey(key)) return key;
  return null;
}

export function modeFromText(raw: string): "buy" | "rent" | null {
  const text = raw.replace(/เช่า\s*ซื้อ|rent[\s-]*to[\s-]*own/gi, " ");   // เช่าซื้อ = รูปแบบข้อเสนอแยกต่างหาก ไม่ใช่ทั้งซื้อและเช่า
  const rent = /เช่า(?!ซื้อ)|ให้เช่า|\brent(?:al)?\b|\blease\b/i.test(text);
  const buy = /ซื้อ|ขาย(?!ฝาก)|\bbuy\b|\bfor sale\b|\bsale\b/i.test(text);
  return rent && !buy ? "rent" : buy && !rent ? "buy" : null;
}

const UNIT: Record<string, number> = { "ล้าน": 1e6, "แสน": 1e5, "หมื่น": 1e4, "พัน": 1e3, "บาท": 1, k: 1e3, m: 1e6 };
const amount = (n: string, u?: string): number | null => {
  const v = Number(n.replace(/,/g, ""));
  if (!Number.isFinite(v) || v <= 0) return null;
  const x = u ? v * (UNIT[u.toLowerCase()] ?? 1) : v;
  return x >= 1000 ? Math.round(x) : null; // ตัวเลขเล็กที่ไม่มีหน่วย (เช่น 3 ห้องนอน) ไม่ใช่ราคา
};
const NUM = String.raw`([\d][\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน|บาท|k|m)?`;
export function priceFromText(text: string): { min: number | null; max: number | null } {
  const mx = new RegExp(String.raw`(?:ไม่เกิน|ต่ำกว่า|น้อยกว่า|ไม่ถึง|งบประมาณ|งบ|under|below|up to|max)\s*${NUM}`, "i").exec(text);
  const mn = new RegExp(String.raw`(?:ตั้งแต่|ไม่ต่ำกว่า|มากกว่า|(?<!ไม่)เกิน|over|above|min)\s*${NUM}`, "i").exec(text);
  return { max: mx ? amount(mx[1], mx[2]) : null, min: mn ? amount(mn[1], mn[2]) : null };
}
export function bedsFromText(text: string): number | null {
  const m = /(\d{1,2})\s*(?:ห้องนอน|ห้อง\s*นอน|bed(?:room)?s?\b|br\b)/i.exec(text);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 20 ? n : null;
}

export function ruleFilters(text: string): RuleFilters {
  const p = priceFromText(text);
  return { mode: modeFromText(text), province: provinceFromText(text), type: typeFromText(text), min: p.min, max: p.max, beds: bedsFromText(text) };
}
export const ruleHasAny = (r: RuleFilters) => Object.values(r).some((v) => v != null);
