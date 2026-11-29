// ตรวจ/แปลงผลลัพธ์ของโมเดลให้เป็นข้อมูลที่ปลอดภัย (pure) — ไม่เชื่อผลจากโมเดลเต็มที่
import { PROPERTY_TYPES } from "@/lib/listings/constants";
import { isProvinceKey } from "@/lib/geo/provinces";
import { provinceFromText, typeFromText, ruleFilters, ruleHasAny, type RuleFilters } from "./rules";
import { FLAG_BY_ID } from "@/lib/fengshui/data";

export type Filters = { mode: "buy" | "rent" | null; province: string | null; type: string | null; min: number | null; max: number | null; beds: number | null; q: string };
// 0 = "ไม่ระบุ" (โมเดลมักใส่ 0 แทนช่องว่าง) → ทิ้ง ไม่ใช่เงื่อนไข "งบไม่เกิน 0 บาท"
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v >= lo && v <= hi ? v : null);

/** ฟิลเตอร์ค้นหา: เฉพาะค่าที่อยู่ใน whitelist; อย่างอื่นทิ้ง (ผู้ใช้เห็นฟิลเตอร์ที่ตีความได้และแก้ได้) */
export function validateFilters(raw: unknown): Filters {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawProvince = typeof o.province === "string" ? o.province.trim() : "";
  const keyish = rawProvince.toLowerCase().replace(/\s+/g, "_");
  const province = isProvinceKey(keyish) ? keyish : rawProvince ? provinceFromText(rawProvince) : null;   // รับชื่อไทย/อังกฤษที่โมเดลตอบมาด้วย
  const rawType = typeof o.type === "string" ? o.type.trim() : "";
  const type = (PROPERTY_TYPES as readonly string[]).includes(rawType) ? rawType : rawType ? typeFromText(rawType) : null;
  const q = typeof o.q === "string" ? o.q.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 60) : "";
  const beds = num(o.beds, 1, 20);
  return { mode: o.mode === "buy" || o.mode === "rent" ? o.mode : null, province, type, min: num(o.min, 1, 1e11), max: num(o.max, 1, 1e11), beds: beds == null ? null : Math.trunc(beds), q };
}

/** รวมผลโมเดลกับกฎจากข้อความผู้ใช้: กฎชนะ; "ซื้อ/เช่า" เชื่อเฉพาะที่ผู้ใช้พูดชัดเจน (กันโมเดลเดาเอง);
 *  ถ้ากฎจับประเภท/จังหวัดได้แล้ว ไม่ใช้คำค้น q ของโมเดล (กันค้นซ้ำซ้อนจนไม่พบ) */
export function mergeFilters(model: Filters | null, rules: RuleFilters, text: string): Filters {
  const m = model ?? { mode: null, province: null, type: null, min: null, max: null, beds: null, q: "" };
  const type = rules.type ?? m.type, province = rules.province ?? m.province;
  const hasMore = Boolean(rules.type || rules.province || m.type || m.province);
  const q = hasMore ? "" : model ? m.q : text.replace(/\s+/g, " ").trim().slice(0, 60);
  return { mode: rules.mode, province, type, min: rules.min ?? m.min, max: rules.max ?? m.max, beds: rules.beds ?? m.beds, q };
}
export { ruleFilters, ruleHasAny };
export const filtersToQuery = (f: Filters): string => {
  const u = new URLSearchParams();
  if (f.mode) u.set("mode", f.mode);
  if (f.province) u.set("province", f.province);
  if (f.type) u.set("type", f.type);
  if (f.min != null) u.set("min", String(Math.trunc(f.min)));
  if (f.max != null) u.set("max", String(Math.trunc(f.max)));
  if (f.beds != null) u.set("beds", String(f.beds));
  if (f.q) u.set("q", f.q);
  return u.toString();
};

export type Plan = { tool: "search" | "details" | "compare" | "explain_match" | "none"; filters?: Filters; slug?: string; slugs?: string[] };
const SLUG = /^[a-z0-9][a-z0-9-]{4,80}$/;
export function validatePlan(raw: unknown): Plan {
  const o = (raw && typeof raw === "object" ? raw : {}) as { tool?: unknown; args?: Record<string, unknown> };
  const a = o.args ?? {};
  switch (o.tool) {
    case "search": return { tool: "search", filters: validateFilters(a) };
    case "details": return typeof a.slug === "string" && SLUG.test(a.slug) ? { tool: "details", slug: a.slug } : { tool: "none" };
    case "explain_match": return typeof a.slug === "string" && SLUG.test(a.slug) ? { tool: "explain_match", slug: a.slug } : { tool: "none" };
    case "compare": { const slugs = Array.isArray(a.slugs) ? a.slugs.filter((s): s is string => typeof s === "string" && SLUG.test(s)).slice(0, 4) : []; return slugs.length >= 2 ? { tool: "compare", slugs } : { tool: "none" }; }
    default: return { tool: "none" };
  }
}

export type Finding = { code: string; note: string };
export type Screening = { risk: "low" | "medium" | "high"; findings: Finding[] };
export function validateScreening(raw: unknown, allowed: readonly string[]): Screening {
  const o = (raw && typeof raw === "object" ? raw : {}) as { risk?: unknown; findings?: unknown };
  const risk = o.risk === "high" || o.risk === "medium" ? o.risk : "low";
  const findings = (Array.isArray(o.findings) ? o.findings : []).slice(0, 10).flatMap((f) => {
    const x = f as { code?: unknown; note?: unknown };
    return typeof x?.code === "string" && allowed.includes(x.code) ? [{ code: x.code, note: typeof x.note === "string" ? x.note.replace(/[<>]/g, "").slice(0, 160) : "" }] : [];
  });
  return { risk: findings.length === 0 && risk !== "low" ? "low" : risk, findings }; // ไม่มีหลักฐาน = ไม่ยกระดับความเสี่ยง
}

export type Room = { kind: string; row: number; col: number; spiral?: boolean };
const ROOM_KINDS = ["bedroom", "bathroom", "toilet", "kitchen", "living", "dining", "stairs", "entrance", "balcony", "other"];
export function validateFloorplan(raw: unknown): { readable: boolean; rooms: Room[] } {
  const o = (raw && typeof raw === "object" ? raw : {}) as { readable?: unknown; rooms?: unknown };
  const rooms = (Array.isArray(o.rooms) ? o.rooms : []).slice(0, 40).flatMap((r) => {
    const x = r as Record<string, unknown>;
    const row = Math.trunc(Number(x.row)), col = Math.trunc(Number(x.col));
    return ROOM_KINDS.includes(String(x.kind)) && row >= 0 && row <= 2 && col >= 0 && col <= 2 ? [{ kind: String(x.kind), row, col, ...(x.spiral === true ? { spiral: true } : {}) }] : [];
  });
  return { readable: o.readable === true && rooms.length > 0, rooms };
}

/** ห้องในช่องกลางของผัง 3×3 → ข้อเสนอแนะ flag ฮวงจุ้ย (ต้องให้เจ้าของยืนยัน — ไม่ใช้ตรง ๆ) */
export function floorplanSuggestions(rooms: Room[]): { flag: string; evidence: string }[] {
  const out: { flag: string; evidence: string }[] = [];
  const center = rooms.filter((r) => r.row === 1 && r.col === 1);
  const add = (flag: string, evidence: string) => { if (FLAG_BY_ID.has(flag) && !out.some((o) => o.flag === flag)) out.push({ flag, evidence }); };
  for (const r of center) {
    if (r.kind === "toilet" || r.kind === "bathroom") add("INT_TOILET_CENTER", "center cell: " + r.kind);
    if (r.kind === "kitchen") add("INT_KITCHEN_CENTER", "center cell: kitchen");
    if (r.kind === "stairs" && r.spiral) add("INT_SPIRAL_STAIR_CENTER", "center cell: spiral stairs");
  }
  return out;
}

/** ข้อมูลรอบที่ตั้ง (ระยะเมตร) → flag ที่ "น่าจะ" เกี่ยวข้อง — เป็นข้อเสนอแนะรอเจ้าของยืนยัน (ระยะสั้น = ใกล้ตัวทรัพย์) */
export function mapSuggestions(s: { hospital_m: number | null; park_m: number | null; transit_m: number | null }): { flag: string; evidence: string }[] {
  const out: { flag: string; evidence: string }[] = [];
  if (s.hospital_m != null && s.hospital_m <= 120) out.push({ flag: "NB_HOSPITAL", evidence: `hospital ~${s.hospital_m} m` });
  if (s.park_m != null && s.park_m <= 300) out.push({ flag: "NB_SCHOOL_PARK", evidence: `park ~${s.park_m} m` });
  return out.filter((o) => FLAG_BY_ID.has(o.flag));
}
