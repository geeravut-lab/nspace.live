// เฟส 13-F: กติกาค่านายหน้าสำเร็จรูป/ดีล — ฟังก์ชันบริสุทธิ์ (ตัวเลขตั้งต้น/เพดานมาจาก deal_settings ในฐานข้อมูล ไม่ hard-code)
import { createHash } from "node:crypto";

export const COMMISSION_KINDS = ["pct", "fixed", "rent_months"] as const;
export type CommissionKind = (typeof COMMISSION_KINDS)[number];
export const DEAL_KINDS = ["sale", "rent"] as const;
export type DealKind = (typeof DEAL_KINDS)[number];
export const DEAL_STATUSES = ["open", "review", "invoiced", "paid", "cancelled"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export type DealSettings = {
  salePctDefault: number; salePctMin: number; salePctMax: number;
  rentMonthsDefault: number; rentMonthsMin: number; rentMonthsMax: number;
  tailDaysDefault: number; tailDaysMax: number;
  agentPlatformSharePct: number; vatPct: number; leakEstimatePct: number;
};
/** ค่าตั้งต้นเมื่อ migration ยังไม่ขึ้น/อ่านไม่ได้ (ตรงกับค่าเริ่มต้นใน migration) */
export const DEFAULT_DEAL_SETTINGS: DealSettings = {
  salePctDefault: 3, salePctMin: 1, salePctMax: 3,
  rentMonthsDefault: 1, rentMonthsMin: 0.5, rentMonthsMax: 1,
  tailDaysDefault: 180, tailDaysMax: 365,
  agentPlatformSharePct: 25, vatPct: 7, leakEstimatePct: 10,
};

type SettingsRow = Record<string, unknown> | null | undefined;
export function parseDealSettings(r: SettingsRow): DealSettings {
  const d = DEFAULT_DEAL_SETTINGS;
  if (!r) return d;
  const n = (k: string, f: number) => { const v = Number(r[k]); return Number.isFinite(v) ? v : f; };
  return {
    salePctDefault: n("sale_pct_default", d.salePctDefault), salePctMin: n("sale_pct_min", d.salePctMin), salePctMax: n("sale_pct_max", d.salePctMax),
    rentMonthsDefault: n("rent_months_default", d.rentMonthsDefault), rentMonthsMin: n("rent_months_min", d.rentMonthsMin), rentMonthsMax: n("rent_months_max", d.rentMonthsMax),
    tailDaysDefault: n("tail_days_default", d.tailDaysDefault), tailDaysMax: n("tail_days_max", d.tailDaysMax),
    agentPlatformSharePct: n("agent_platform_share_pct", d.agentPlatformSharePct), vatPct: n("vat_pct", d.vatPct), leakEstimatePct: n("leak_estimate_pct", d.leakEstimatePct),
  };
}

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
export const MAX_FIXED_THB = 100_000_000;
export const MIN_TAIL_DAYS = 30;

/** ตรวจข้อเสนอค่านายหน้าของเจ้าของ — คืนรหัสข้อผิดพลาด (err_*) หรือ null */
export const kindFitsDeal = (kind: CommissionKind, deal: DealKind): boolean => kind === "fixed" || (kind === "pct" && deal === "sale") || (kind === "rent_months" && deal === "rent");

/** ชนิดดีลที่ประกาศรองรับ จากชนิดข้อเสนอ (listing_offers.offer_type) */
export function dealKindsOf(offerTypes: readonly string[]): DealKind[] {
  const out: DealKind[] = [];
  if (offerTypes.some((o) => ["sale", "leasehold", "rent_to_own", "down_transfer"].includes(o))) out.push("sale");
  if (offerTypes.some((o) => ["rent", "rent_short"].includes(o))) out.push("rent");
  return out;
}

export function validateCommission(i: { kind: unknown; value: unknown; tailDays: unknown }, dealKinds: DealKind | readonly DealKind[], s: DealSettings): string | null {
  const kinds = typeof dealKinds === "string" ? [dealKinds] : dealKinds;
  const kind = i.kind as CommissionKind;
  const value = Number(i.value);
  const tail = Number(i.tailDays);
  if (!COMMISSION_KINDS.includes(kind)) return "err_commission_kind";
  if (!Number.isFinite(value) || value <= 0) return "err_commission_value";
  if (!kinds.length || !kinds.some((d) => kindFitsDeal(kind, d))) return "err_commission_kind";
  if (kind === "pct" && (value < s.salePctMin || value > s.salePctMax)) return "err_commission_range";
  if (kind === "rent_months" && (value < s.rentMonthsMin || value > s.rentMonthsMax)) return "err_commission_range";
  if (kind === "fixed" && value > MAX_FIXED_THB) return "err_commission_range";
  if (!Number.isInteger(tail) || tail < MIN_TAIL_DAYS || tail > s.tailDaysMax) return "err_commission_tail";
  return null;
}

export type Terms = { kind: CommissionKind; value: number };
/** ค่านายหน้ารวม (ก่อน VAT) — price = ราคาขายจริง หรือค่าเช่ารายเดือน (ดีลเช่า) */
export function commissionAmount(t: Terms, price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  switch (t.kind) {
    case "pct": return round2((price * t.value) / 100);
    case "rent_months": return round2(price * t.value);
    case "fixed": return round2(t.value);
  }
}

export type Invoice = { commission: number; platform: number; agentShare: number; vat: number; total: number };
/** แบ่งค่านายหน้า: NSpace ได้ platformSharePct% (เจ้าของโพสต์เอง = 100) ส่วนที่เหลือเป็นของตัวแทน (บันทึกไว้ ไม่ได้รับ/จ่ายผ่านระบบ) ; VAT คิดจากส่วนของ NSpace */
export function invoiceFor(commission: number, platformSharePct: number, vatPct: number): Invoice {
  const share = Math.max(0, Math.min(100, platformSharePct));
  const platform = round2((commission * share) / 100);
  const agentShare = round2(commission - platform);
  const vat = round2((platform * Math.max(0, vatPct)) / 100);
  return { commission: round2(commission), platform, agentShare, vat, total: round2(platform + vat) };
}

/** วันสิ้นสุดระยะคุ้มครอง (tail) นับจากวันที่ผู้ซื้อ/ผู้เช่าติดต่อผ่านระบบ — รูปแบบ YYYY-MM-DD */
export function tailUntil(fromIso: string, days: number): string {
  return new Date(new Date(fromIso).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** แฮชข้อตกลงค่านายหน้า — ล็อกเนื้อหาที่เจ้าของเซ็น (ลำดับ key คงที่) */
export function commissionHash(t: { listingId: string; ownerId: string; kind: string; value: number; tailDays: number; template: string }): string {
  const canon = JSON.stringify([t.template, t.listingId, t.ownerId, t.kind, Number(t.value).toFixed(2), t.tailDays]);
  return createHash("sha256").update(canon).digest("hex");
}
export const COMMISSION_TEMPLATE = "commission-v1";

const MAP: Record<DealStatus, DealStatus[]> = {
  open: ["review", "cancelled"],
  review: ["invoiced", "open", "cancelled"],
  invoiced: ["paid", "cancelled"],
  paid: [],
  cancelled: [],
};
export const canMoveDeal = (from: string, to: string): boolean => (MAP[from as DealStatus] ?? []).includes(to as DealStatus);

/** วันที่โอน/เริ่มสัญญา: ห้ามอนาคตเกิน 1 วัน และต้องไม่เก่ากว่า 2 ปี */
export function validCompletedOn(d: string, todayIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + "T00:00:00Z").getTime();
  const now = new Date(todayIso + "T00:00:00Z").getTime();
  return Number.isFinite(t) && t <= now + 86_400_000 && t >= now - 2 * 365 * 86_400_000;
}

export const validDealPrice = (n: number): boolean => Number.isFinite(n) && n > 0 && n <= 100_000_000_000;

/** รายการ "หลุดระบบ" ที่ควรติดตาม: ลีดสถานะ won หรือประกาศ sold/rented ที่ไม่มีดีลผูกอยู่ */
export function isLeakCandidate(i: { leadStage?: string; listingStatus?: string; hasDeal: boolean; hasCommission: boolean }): boolean {
  if (i.hasDeal || !i.hasCommission) return false;
  return i.leadStage === "won" || i.listingStatus === "sold" || i.listingStatus === "rented";
}
