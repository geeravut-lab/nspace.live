// สถิติการใช้งาน (เฟส 11): รายการคีย์อยู่ในโค้ด — พิมพ์ผิด/ไม่อยู่ในรายการ = ไม่บันทึก (กันผู้ไม่หวังดียิงคีย์แปลกปลอมเข้าฐานข้อมูล)
import { NAV } from "@/config/nav";

export const NAV_KEYS: readonly string[] = NAV.filter((i) => !i.adminOnly).map((i) => i.key);

export const TOOL_KEYS = [
  "calc_mortgage", "calc_transfer", "calc_yield", "calc_rvb",        // เครื่องคำนวณ 4 แบบ
  "auspicious",                                                       // ฤกษ์โอน/เข้าอยู่
  "compare",                                                          // เปรียบเทียบทรัพย์
  "compass_listing", "compass_tool", "compass_owner",                 // เข็มทิศ (ตรวจทิศหน้าบ้าน / เครื่องมือ / ตอนลงประกาศ)
  "ai_assistant", "ai_nl_search", "ai_analysis", "ai_write", "ai_translate", // AI
  "avatar_open",                                                      // อวตาร AI ผู้ช่วยพาชม
  "live_watch",                                                       // ไลฟ์พาชม
  "expert_open",                                                      // ปรึกษาซินแส
  "fs_report",                                                        // รายงานฮวงจุ้ยของทรัพย์
  "match_profile",                                                    // โปรไฟล์ฮวงจุ้ยผู้ซื้อ
] as const;
export type ToolKey = (typeof TOOL_KEYS)[number];

export const isNavKey = (k: unknown): k is string => typeof k === "string" && NAV_KEYS.includes(k);
export const isToolKey = (k: unknown): k is ToolKey => typeof k === "string" && (TOOL_KEYS as readonly string[]).includes(k);

/** ช่วงราคาของการค้นหา — ต้องตรงกับฟังก์ชัน SQL usage_band (ซื้อ/ลงทุน = ราคาขาย · เช่า = ค่าเช่าต่อเดือน) */
export function priceBand(mode: string | null | undefined, price: number | null | undefined): string {
  if (price == null || !Number.isFinite(price)) return "any";
  if (mode === "rent") return price < 10_000 ? "r0" : price < 20_000 ? "r1" : price < 40_000 ? "r2" : price < 80_000 ? "r3" : "r4";
  return price < 1e6 ? "b0" : price < 2e6 ? "b1" : price < 3e6 ? "b2" : price < 5e6 ? "b3" : price < 1e7 ? "b4" : "b5";
}

/** บอท/ตัวตรวจสอบอัตโนมัติ — ไม่นับเป็นพฤติกรรมลูกค้า */
export const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|uptime|headless|lighthouse|pingdom|curl|wget|python-requests|node-fetch|undici/i;
export const isBot = (ua: string | null | undefined) => !ua || BOT_UA.test(ua);

/** เก็บข้อมูลย้อนหลัง 13 เดือน (≈396 วัน) แล้วลบด้วยกฎ cleanup_old */
export const USAGE_RETENTION_DAYS = 396;

export const cleanKey = (v: string | null | undefined): string | null => (v && /^[a-z0-9_]{1,40}$/.test(v) ? v : null);
