// กติการาคา/แพ็กเกจ/Boost — ฟังก์ชันบริสุทธิ์ (ตัวเลขเงินมาจาก price_list ในฐานข้อมูล ไม่ hard-code)

export const PAY_KINDS = ["boost", "plan", "fs_report", "fs_pack", "expert", "rent", "service", "commission"] as const;
export type PayKind = (typeof PAY_KINDS)[number];

export const BOOST_CODES = { boost_7d: 7, boost_30d: 30 } as const;
export type BoostCode = keyof typeof BOOST_CODES;
export const isBoostCode = (c: unknown): c is BoostCode => typeof c === "string" && c in BOOST_CODES;

export const PLANS = {
  agent_basic: { code: "plan_agent_basic", boostCredits: 2, offMarket: false, days: 30 },
  agent_pro: { code: "plan_agent_pro", boostCredits: 6, offMarket: true, days: 30 },
} as const;
export type PlanKey = keyof typeof PLANS;
export const isPlanKey = (p: unknown): p is PlanKey => typeof p === "string" && p in PLANS;

export const PACK_CREDITS = 5;
export const MAX_SLIP_BYTES = 4 * 1024 * 1024;

const DAY = 86_400_000;
/** Boost ต่อเนื่อง: ถ้ายังมี boost อยู่ ให้ต่อจากวันหมดเดิม */
export function nextBoostEnd(now: number, currentEnd: string | null, days: number): { startsAt: number; endsAt: number } {
  const cur = currentEnd ? new Date(currentEnd).getTime() : 0;
  const startsAt = cur > now ? cur : now;
  return { startsAt, endsAt: startsAt + days * DAY };
}

export function planEnd(now: number, days: number, currentEnd: string | null): number {
  const cur = currentEnd ? new Date(currentEnd).getTime() : 0;
  return (cur > now ? cur : now) + days * DAY;
}

/** สถานะรายการชำระ → ผู้ชำระทำอะไรได้ */
export function canUploadSlip(status: string): boolean {
  return status === "awaiting_payment" || status === "rejected";
}

/** ส่วนแบ่งแพลตฟอร์มของค่าซินแส (ปัดเป็นสตางค์) */
export function platformFee(fee: number, commissionPct: number): number {
  return Math.round(fee * Math.max(0, Math.min(60, commissionPct))) / 100;
}

/** ค่าเช่าเดือนแรกคิดตามจำนวนวันจริงหรือไม่ — ใช้เต็มเดือนเสมอ (ตามสัญญา) ; คืนรายการงวด (วันที่ 1 ของเดือน) ในช่วงสัญญา */
export function invoicePeriods(start: string, end: string): string[] {
  const out: string[] = [];
  const s = new Date(start + "T00:00:00Z");
  const e = new Date(end + "T00:00:00Z");
  const d = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1));
  while (d <= e && out.length < 240) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}
export function dueDateFor(period: string, dueDay: number): string {
  const d = new Date(period + "T00:00:00Z");
  d.setUTCDate(Math.max(1, Math.min(28, dueDay)));
  return d.toISOString().slice(0, 10);
}
