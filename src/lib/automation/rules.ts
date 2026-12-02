// กฎอัตโนมัติ: ตารางบอกแค่ "รันไหม" และ "ใช้ตัวเลขอะไร"; เงื่อนไขอยู่ในโค้ดนี้ (pure, รับเวลาเข้ามา ไม่เรียก Date เอง)
export type RuleRow = { key: string; enabled: boolean; params: Record<string, unknown> };
export type RuleSet = Map<string, RuleRow>;

export function parseRules(rows: unknown): RuleSet {
  const m: RuleSet = new Map();
  if (!Array.isArray(rows)) return m;
  for (const r of rows) {
    if (!r || typeof r !== "object" || typeof (r as RuleRow).key !== "string") continue;
    const p = (r as RuleRow).params;
    m.set((r as RuleRow).key, { key: (r as RuleRow).key, enabled: (r as RuleRow).enabled !== false, params: p && typeof p === "object" && !Array.isArray(p) ? p : {} });
  }
  return m;
}
/** ไม่มีแถว = เปิด (อ่านตารางไม่ได้ก็ยังทำงาน) */
export const ruleEnabled = (rules: RuleSet, key: string) => rules.get(key)?.enabled ?? true;
export function ruleNumber(rules: RuleSet, key: string, param: string, fallback: number, max = 10_000): number {
  const raw = rules.get(key)?.params[param];
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : fallback;
}

export const DEFAULT_PARAMS: Record<string, Record<string, number>> = {
  listing_freshness: { remind_days: 75, expire_days: 120 },
  viewing_reminder: { hours_before: 24 },
  new_listing_match: { max_per_user: 3, lookback_hours: 24 },
  price_drop: { min_pct: 3, lookback_hours: 24 },
  lead_stale: { days: 3 },
  queue_expire: { hours: 24 },
  cleanup_old: { days: 90 },
  takra_sync: { limit: 15 },
  boost_expire: {},
  rent_reminder: { days_before: 3 },
  health_watch: { queue_max: 200, slip_hours: 48 },
  service_followup: { reminder_hour: 17, silent_days: 7 },
};
/** ชื่อกฎทั้งหมดตามลำดับรัน */
export const RULE_ORDER = ["listing_freshness", "viewing_reminder", "new_listing_match", "price_drop", "lead_stale", "takra_sync", "boost_expire", "rent_reminder", "service_followup", "health_watch", "queue_expire", "cleanup_old"] as const;

/** เวลาไทย (server อยู่ UTC) */
export const bangkokHour = (now: number) => new Date(now + 7 * 3600_000).getUTCHours();
export const bangkokDate = (now: number) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

const DAY = 86_400_000;
/** ประกาศที่เผยแพร่: ยังสด / ควรเตือน / ควรหมดอายุ — วัดจากการยืนยันล่าสุด (ไม่มี = วันที่เผยแพร่) */
export function freshnessStage(o: { now: number; lastConfirmedAt: string | null; publishedAt: string | null; remindDays: number; expireDays: number }): "fresh" | "remind" | "expire" {
  const ref = o.lastConfirmedAt ?? o.publishedAt;
  if (!ref) return "fresh";
  const age = (o.now - new Date(ref).getTime()) / DAY;
  if (age >= o.expireDays) return "expire";
  if (age >= o.remindDays) return "remind";
  return "fresh";
}

/** นัดชมที่ยืนยันแล้ว อยู่ในช่วง [now, now+hours] → ควรเตือน */
export const viewingReminderDue = (now: number, startsAt: string, hoursBefore: number) => {
  const dt = new Date(startsAt).getTime() - now;
  return dt > 0 && dt <= hoursBefore * 3600_000;
};

/** ราคาลดกี่เปอร์เซ็นต์ (เทียบราคาเดิม→ใหม่); ไม่ลด = 0 */
export const dropPct = (before: number, after: number) => (before > 0 && after < before ? ((before - after) / before) * 100 : 0);

export const leadStale = (now: number, updatedAt: string, days: number) => (now - new Date(updatedAt).getTime()) / DAY >= days;

export type Wish = { mode: "buy" | "rent"; provinces: string[]; property_types: string[]; max_price_thb: number | null; min_bedrooms: number | null };
export type WishListing = { province: string | null; property_type: string; bedrooms: number | null; offers: { offer_type: string; price_thb: number }[] };
const BUY = ["sale", "leasehold", "rent_to_own", "down_transfer"];
const RENT = ["rent"];
/** ทรัพย์ตรงความต้องการหรือไม่ (ไม่รวมคะแนนฮวงจุ้ย — ตรวจแยกที่ server เมื่อผู้ซื้อกำหนด) */
export function wishMatches(w: Wish, l: WishListing): boolean {
  if (w.provinces.length && (!l.province || !w.provinces.includes(l.province))) return false;
  if (w.property_types.length && !w.property_types.includes(l.property_type)) return false;
  if (w.min_bedrooms != null && (l.bedrooms ?? -1) < w.min_bedrooms) return false;
  const kinds = w.mode === "buy" ? BUY : RENT;
  const offers = l.offers.filter((o) => kinds.includes(o.offer_type));
  if (!offers.length) return false;
  if (w.max_price_thb != null && !offers.some((o) => o.price_thb <= w.max_price_thb!)) return false;
  return true;
}

type Summary = { rules?: Record<string, number>; line?: { sent?: number; failed?: number; blocked?: number; skipped?: number; retrying?: number; stopped?: string | null }; stoppedEarlyAt?: string };
/** สรุปรอบ tick เป็นบรรทัดภาษาคน (ไม่ใช่ JSON) */
export function describeTick(s: unknown, titles: Record<string, string>, off = "ปิดอยู่", stopped = "หยุดก่อนเพราะเกินเวลา"): string[] {
  const x = (s && typeof s === "object" ? s : {}) as Summary;
  const out: string[] = [];
  for (const [k, n] of Object.entries(x.rules ?? {})) out.push(`${titles[k] ?? k}: ${n < 0 ? off : n}`);
  if (x.line) out.push(`LINE: ส่ง ${x.line.sent ?? 0} · ล้มเหลว ${x.line.failed ?? 0} · ถูกบล็อก ${x.line.blocked ?? 0} · ข้าม ${x.line.skipped ?? 0} · รอลองใหม่ ${x.line.retrying ?? 0}${x.line.stopped ? ` (หยุด: ${x.line.stopped})` : ""}`);
  if (x.stoppedEarlyAt) out.push(`${stopped}: ${titles[x.stoppedEarlyAt] ?? x.stoppedEarlyAt}`);
  return out;
}
