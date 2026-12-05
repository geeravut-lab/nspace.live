// รายชื่อสวิตช์อยู่ในโค้ด ค่าที่ตั้งอยู่ในฐานข้อมูล — เก็บเฉพาะที่ "ปิด" (key ที่ไม่มี = เปิด)
// ดู docs/FEATURE-FLAGS-KNOWLEDGE.md
export const FEATURE_FLAGS = [
  "listing_by_owner",
  "listing_by_agent",
  "feng_shui",
  "feng_shui_external",
  "ai_chat",
  "avatar_live",
  "short_stay",
  "services",
  "deals",
  "line_notify",
  "install_prompt",
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];
export type FlagState = Record<FeatureFlag, boolean>;

/** สิทธิ์ลงประกาศ — แสดงเป็นหมวดแยกในหน้าแอดมิน */
export const LISTING_FLAGS: readonly FeatureFlag[] = ["listing_by_owner", "listing_by_agent"];

export function isFeatureFlag(v: unknown): v is FeatureFlag {
  return typeof v === "string" && (FEATURE_FLAGS as readonly string[]).includes(v);
}

/** อ่านกว้าง: ค่าใดไม่ใช่ false ชัด ๆ = เปิด */
export function parseFlags(raw: unknown): FlagState {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = {} as FlagState;
  for (const f of FEATURE_FLAGS) out[f] = o[f] !== false;
  return out;
}

/** คืนค่าที่จะเขียนลงคอลัมน์: เก็บเฉพาะ flag ที่ปิด (ทิ้ง key ที่ไม่รู้จัก) */
export function withFlag(raw: unknown, flag: FeatureFlag, on: boolean): Record<string, false> {
  const state = parseFlags(raw);
  state[flag] = on;
  const out: Record<string, false> = {};
  for (const f of FEATURE_FLAGS) if (!state[f]) out[f] = false;
  return out;
}
