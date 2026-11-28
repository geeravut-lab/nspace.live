// ปฏิทินฤกษ์แบบจีน (เสาวัน + 12 เทพประจำวัน 建除十二神 + ชงกับปีเกิด) — pure
// ⚠️ ความเชื่อ/ประเพณี: ใช้เป็นแนวทางประกอบ ไม่ใช่ข้อเท็จจริง; ตำราต่างสำนักให้ผลต่างกัน และไม่รวมวันหยุดราชการไทย
export const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;
export const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
export const OFFICERS = ["建", "除", "滿", "平", "定", "執", "破", "危", "成", "收", "開", "閉"] as const;
export type Officer = (typeof OFFICERS)[number];
export type Purpose = "transfer" | "move_in";

/** เลขวันจูเลียน (เที่ยงวัน) ของวันที่ปฏิทินเกรโกเรียน */
export function julianDay(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** เสาวัน (60 หลัก): 2000-01-01 = 戊午 (index 54) */
export function dayPillar(y: number, m: number, d: number) {
  const idx = mod(julianDay(y, m, d) - 11, 60);
  return { idx, stem: idx % 10, branch: idx % 12, name: STEMS[idx % 10] + BRANCHES[idx % 12] };
}

/** ลองจิจูดสุริยะ (องศา) — สูตรความแม่นยำต่ำ (±0.01°) พอสำหรับหาเดือนตามฤดู */
export function sunLongitude(jd: number): number {
  const n = jd - 2451545.0;
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = (mod(357.528 + 0.9856003 * n, 360) * Math.PI) / 180;
  return mod(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g), 360);
}
/** กิ่งของเดือนจีน (寅 = เริ่มลี่ชุน ลองจิจูด 315°) */
export function monthBranch(y: number, m: number, d: number): number {
  const lon = sunLongitude(julianDay(y, m, d) - 0.5 + 0.5); // เที่ยงวัน
  return (Math.floor(mod(lon - 315, 360) / 30) + 2) % 12;
}
/** ห่างขอบเขตเดือนไม่ถึง ~1 วัน = ผลอาจคลาดเคลื่อน (ต้องคำนวณเวลาจริงของ 節) */
export function nearMonthBoundary(y: number, m: number, d: number): boolean {
  const lon = sunLongitude(julianDay(y, m, d));
  const within = mod(lon - 315, 30);
  return within < 1.1 || within > 28.9;
}
export const officerOf = (dayBranch: number, month: number): Officer => OFFICERS[mod(dayBranch - month, 12)];

const SCORE: Record<Officer, number> = { 成: 3, 開: 3, 定: 2, 滿: 2, 收: 1, 除: 1, 平: 0, 建: 0, 執: -1, 危: -2, 閉: -2, 破: -3 };
/** กิ่งปีเกิดตามปีจีน (ปรับลี่ชุนแล้วโดยผู้เรียก): 2020 = 子 */
export const yearBranch = (chineseYear: number) => mod(chineseYear - 4, 12);
export const clashes = (a: number, b: number) => mod(a - b, 12) === 6;

export type DayRating = { date: string; weekday: number; pillar: string; officer: Officer; score: number; reasons: string[]; boundary: boolean };
export function rateDay(date: string, o: { purpose: Purpose; birthBranches?: number[]; chineseYear?: number }): DayRating {
  const [y, m, d] = date.split("-").map(Number);
  const p = dayPillar(y, m, d);
  const mb = monthBranch(y, m, d);
  const off = officerOf(p.branch, mb);
  let score = SCORE[off];
  const reasons: string[] = [`officer:${off}`];
  if (off === "破" || off === "危" || off === "閉") reasons.push("avoid_officer");
  if (o.purpose === "move_in" && off === "建") { score -= 1; reasons.push("move_in_jian"); }
  for (const b of o.birthBranches ?? []) if (clashes(p.branch, b)) { score -= 4; reasons.push("clash_birth"); break; }
  if (o.chineseYear != null && clashes(p.branch, yearBranch(o.chineseYear))) { score -= 2; reasons.push("clash_year"); } // 歲破
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { date, weekday, pillar: p.name, officer: off, score, reasons, boundary: nearMonthBoundary(y, m, d) };
}

/** วันที่ในช่วง [start, start+days) เรียงตามวัน; transfer = เฉพาะวันธรรมดา (สำนักงานที่ดินปิดเสาร์-อาทิตย์) */
export function rateRange(start: string, days: number, o: { purpose: Purpose; birthBranches?: number[]; chineseYear?: number }): DayRating[] {
  const [y, m, d] = start.split("-").map(Number);
  const out: DayRating[] = [];
  for (let i = 0; i < Math.min(days, 180); i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const date = dt.toISOString().slice(0, 10);
    const wd = dt.getUTCDay();
    if (o.purpose === "transfer" && (wd === 0 || wd === 6)) continue;
    out.push(rateDay(date, o));
  }
  return out;
}
export const bestDays = (r: DayRating[], n = 8) => [...r].filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.date.localeCompare(b.date)).slice(0, n);
