// รายชื่อเหตุการณ์สถิติอยู่ในโค้ด (พิมพ์ผิด = คอมไพล์ไม่ผ่าน) — ดู docs/USAGE-ANALYTICS-KNOWLEDGE.md
// เหตุการณ์ไม่มีเนื้อหาของผู้ใช้: ชื่อ + วัน + user + แท็กสั้น ๆ เท่านั้น
export const EVENTS = [
  "active", "signup",
  "listing_created", "listing_submitted", "listing_published",
  "favorite_added", "chat_started", "viewing_requested", "offer_made", "review_posted",
  "ai_used", "report_viewed",
  "payment_created", "payment_submitted", "payment_approved", "boost_started", "plan_started",
  "contract_signed", "invoice_paid", "repair_requested", "expert_booked", "service_requested", "service_contract_signed", "service_accepted", "referral_requested",
] as const;
export type ProductEvent = (typeof EVENTS)[number];

/** แท็ก: ตัวพิมพ์เล็ก/ตัวเลข/ขีดล่าง ≤ 40 — ไม่ผ่านรูปแบบ = ทิ้ง */
export function cleanTag(v: string | undefined | null): string | null {
  if (!v) return null;
  const s = String(v).toLowerCase();
  return /^[a-z0-9_]{1,40}$/.test(s) ? s : null;
}

export type FunnelStep = { event: ProductEvent; users: number; pctOfPrev: number | null; pctOfFirst: number | null };

/** funnel นับ "คนต่อขั้นในช่วงเวลา" ไม่ใช่ cohort — ขั้นหลังอาจมากกว่าขั้นก่อนได้ แสดงตามจริง */
export function buildFunnel(steps: readonly ProductEvent[], usersByEvent: Record<string, number>): FunnelStep[] {
  const out: FunnelStep[] = [];
  let first = 0;
  let prev = 0;
  steps.forEach((event, i) => {
    const users = Math.max(0, Math.floor(usersByEvent[event] ?? 0));
    if (i === 0) first = users;
    out.push({ event, users, pctOfPrev: i === 0 || prev === 0 ? null : Math.round((users / prev) * 1000) / 10, pctOfFirst: first === 0 ? null : Math.round((users / first) * 1000) / 10 });
    prev = users;
  });
  return out;
}

export const SUPPLY_FUNNEL: readonly ProductEvent[] = ["signup", "listing_created", "listing_submitted", "listing_published"];
export const DEMAND_FUNNEL: readonly ProductEvent[] = ["signup", "favorite_added", "chat_started", "viewing_requested", "offer_made"];
export const REVENUE_FUNNEL: readonly ProductEvent[] = ["payment_created", "payment_submitted", "payment_approved"];

export function retentionRate(eligible: number, returned: number): number | null {
  return eligible > 0 ? Math.round((returned / eligible) * 1000) / 10 : null;
}

export type Analytics = {
  days: number; dau: number; wau: number; mau: number;
  daily: { day: string; n: number }[];
  events: { event: string; n: number; users: number }[];
  retention: { cohort: number; d1_eligible: number; d1: number; d7_eligible: number; d7: number };
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
/** ผลจากฐานข้อมูลเพี้ยนบางส่วน → แสดงเป็น 0 แทนหน้าแตก */
export function parseAnalytics(raw: unknown): Analytics {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const r = (o.retention && typeof o.retention === "object" ? o.retention : {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    days: num(o.days) || 30, dau: num(o.dau), wau: num(o.wau), mau: num(o.mau),
    daily: arr(o.daily).filter((x): x is { day: string; n: number } => !!x && typeof (x as { day?: unknown }).day === "string").map((x) => ({ day: x.day, n: num(x.n) })),
    events: arr(o.events).filter((x): x is { event: string; n: number; users: number } => !!x && typeof (x as { event?: unknown }).event === "string").map((x) => ({ event: x.event, n: num(x.n), users: num(x.users) })),
    retention: { cohort: num(r.cohort), d1_eligible: num(r.d1_eligible), d1: num(r.d1), d7_eligible: num(r.d7_eligible), d7: num(r.d7) },
  };
}
