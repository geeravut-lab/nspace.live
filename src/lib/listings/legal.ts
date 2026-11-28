// ตัวตรวจข้อเสนอตามกฎหมายไทย — ค่าตัวเลขแอดมินแก้ได้ที่ /admin/legal (platform_settings.legal)
// ⚠️ ตัวเลขทั้งหมดต้องให้ทนายตรวจก่อนเปิดใช้เชิงพาณิชย์เต็มรูปแบบ (docs/NSPACE-PLAN.md ข้อ 11)
import { type OfferType, OFFER_TYPES } from "./constants";

export type LegalConfig = {
  /** เงินประกัน + ค่าเช่าล่วงหน้ารวมกันไม่เกินกี่เดือน (ประกาศ สคบ. สัญญาเช่าที่อยู่อาศัย 2568 — ผู้ให้เช่า ≥ 3 ห้อง) */
  rentCapMonths: number;
  /** เช่าระยะสั้นที่ NSpace เปิดให้ลง (วัน) — ต่ำกว่า 30 วัน = เข้าข่ายธุรกิจโรงแรม ต้องมีใบอนุญาต/เลขรับแจ้ง */
  shortRentMinDays: number;
  shortRentMaxDays: number;
  /** เช่าระยะยาวสูงสุดตาม ป.พ.พ. ม.540 */
  leaseMaxYears: number;
  /** สัญญาเช่าเกินกี่ปีต้องจดทะเบียนที่สำนักงานที่ดิน (ม.538) */
  leaseRegisterOverYears: number;
};

export const DEFAULT_LEGAL: LegalConfig = {
  rentCapMonths: 3,
  shortRentMinDays: 14,
  shortRentMaxDays: 29,
  leaseMaxYears: 30,
  leaseRegisterOverYears: 3,
};

const clampNum = (v: unknown, d: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : d;

/** อ่านแบบใจกว้าง: ช่องเสีย/หาย = ค่าเริ่มต้น */
export function parseLegal(raw: unknown): LegalConfig {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const min = clampNum(o.short_rent_min_days, DEFAULT_LEGAL.shortRentMinDays, 1, 29);
  const max = clampNum(o.short_rent_max_days, DEFAULT_LEGAL.shortRentMaxDays, 1, 29);
  return {
    rentCapMonths: clampNum(o.rent_cap_months, DEFAULT_LEGAL.rentCapMonths, 0, 24),
    shortRentMinDays: Math.min(min, max),
    shortRentMaxDays: Math.max(min, max),
    leaseMaxYears: clampNum(o.lease_max_years, DEFAULT_LEGAL.leaseMaxYears, 1, 99),
    leaseRegisterOverYears: clampNum(o.lease_register_over_years, DEFAULT_LEGAL.leaseRegisterOverYears, 1, 30),
  };
}

export function legalToColumn(c: LegalConfig): Record<string, number> {
  const out: Record<string, number> = {};
  if (c.rentCapMonths !== DEFAULT_LEGAL.rentCapMonths) out.rent_cap_months = c.rentCapMonths;
  if (c.shortRentMinDays !== DEFAULT_LEGAL.shortRentMinDays) out.short_rent_min_days = c.shortRentMinDays;
  if (c.shortRentMaxDays !== DEFAULT_LEGAL.shortRentMaxDays) out.short_rent_max_days = c.shortRentMaxDays;
  if (c.leaseMaxYears !== DEFAULT_LEGAL.leaseMaxYears) out.lease_max_years = c.leaseMaxYears;
  if (c.leaseRegisterOverYears !== DEFAULT_LEGAL.leaseRegisterOverYears) out.lease_register_over_years = c.leaseRegisterOverYears;
  return out;
}

export type OfferDetails = {
  option_price_thb?: number | null;
  rent_credit_pct?: number | null;
  option_months?: number | null;
  down_paid_thb?: number | null;
  remaining_thb?: number | null;
  project_name?: string | null;
  yearly_price_thb?: number | null;
  rooms_total?: number | null; shared_facilities?: boolean; min_hours?: number | null; capacity?: number | null; no_overnight?: boolean;
  condo_rule_checked?: boolean; not_spk?: boolean; leaseback_rent_thb?: number | null; leaseback_months?: number | null; closes_on?: string | null;
  annual_return_pct?: number | null; term_months?: number | null; deal_kind?: "sale_with_redemption" | "mortgage" | null; registered_at_land_office?: boolean;
};

export type OfferInput = {
  offer_type: OfferType;
  price_thb: number;
  price_unit?: "total" | "month" | "week" | "night" | "year" | "hour" | "day";
  negotiable?: boolean;
  deposit_months?: number | null;
  advance_months?: number | null;
  min_term_months?: number | null;
  min_term_days?: number | null;
  lease_years?: number | null;
  details?: OfferDetails;
  license_kind?: "hotel_license" | "notification" | null;
  license_no?: string | null;
  active?: boolean;
};

/** เพดานผลตอบแทนขายฝาก/จำนองต่อปี (ตัวเลขนี้ต้องให้ทนายตรวจ — ดูแผนข้อ 11) */
export const MAX_ANNUAL_RETURN_PCT = 15;

export const LICENSE_NO_RE = /^[A-Za-z0-9ก-๙./-]{3,40}$/;

/**
 * ตรวจข้อเสนอหนึ่งรายการ
 * - errors = ต้องแก้ก่อนบันทึก (รหัส err_offer_*)
 * - flags  = คำเตือน/ข้อสังเกตที่เก็บไว้ให้ทีมงานเห็นตอนตรวจ (รหัส flag_*) ไม่ขวางการบันทึก
 */
export function checkOffer(o: OfferInput, legal: LegalConfig = DEFAULT_LEGAL): { errors: string[]; flags: string[] } {
  const errors: string[] = [];
  const flags: string[] = [];
  if (!OFFER_TYPES.includes(o.offer_type)) return { errors: ["err_offer_type"], flags };
  if (!(typeof o.price_thb === "number") || !Number.isFinite(o.price_thb) || o.price_thb <= 0 || o.price_thb >= 1e11) errors.push("err_offer_price");
  const d = o.details ?? {};
  switch (o.offer_type) {
    case "rent": {
      const dep = o.deposit_months ?? 0;
      const adv = o.advance_months ?? 0;
      if (dep < 0 || adv < 0 || dep > 24 || adv > 24) errors.push("err_offer_months");
      else if (dep + adv > legal.rentCapMonths) flags.push("flag_rent_over_cap");
      break;
    }
    case "rent_short": {
      const days = o.min_term_days;
      if (days == null || days < legal.shortRentMinDays || days > legal.shortRentMaxDays) errors.push("err_offer_short_days");
      if (!o.license_kind || !o.license_no) errors.push("err_offer_license_required");
      else if (!LICENSE_NO_RE.test(o.license_no)) errors.push("err_offer_license_format");
      if (o.price_unit && o.price_unit !== "week" && o.price_unit !== "night") errors.push("err_offer_unit");
      break;
    }
    case "leasehold": {
      const y = o.lease_years;
      if (y == null || y < 1 || y > legal.leaseMaxYears) errors.push("err_offer_lease_years");
      else if (y > legal.leaseRegisterOverYears) flags.push("flag_lease_must_register");
      break;
    }
    case "rent_to_own": {
      if (!(d.option_price_thb && d.option_price_thb > 0)) errors.push("err_offer_option_price");
      if (d.rent_credit_pct != null && (d.rent_credit_pct < 0 || d.rent_credit_pct > 100)) errors.push("err_offer_credit");
      if (d.option_months != null && (d.option_months < 1 || d.option_months > 120)) errors.push("err_offer_option_months");
      flags.push("flag_rent_to_own_written");
      break;
    }
    case "down_transfer": {
      if (!(d.down_paid_thb && d.down_paid_thb > 0)) errors.push("err_offer_down_paid");
      if (d.remaining_thb != null && d.remaining_thb < 0) errors.push("err_offer_remaining");
      flags.push("flag_down_developer_consent");
      break;
    }
    case "coliving": {
      const rooms = d.rooms_total;
      if (rooms == null || rooms < 1) errors.push("err_offer_rooms");
      else if (rooms >= 3) flags.push("flag_coliving_rules"); // ประกาศ สคบ. 2568 ใช้กับสัญญาเช่า ≥ 3 ห้อง
      break;
    }
    case "space_hourly": {
      if (d.no_overnight !== true) errors.push("err_offer_no_overnight"); // พักค้าง = เข้าข่ายธุรกิจโรงแรม
      if (d.min_hours == null || d.min_hours < 1) errors.push("err_offer_min_hours");
      if (o.price_unit && o.price_unit !== "hour" && o.price_unit !== "day") errors.push("err_offer_unit");
      flags.push("flag_space_hourly_no_stay");
      break;
    }
    case "parking": {
      if (d.condo_rule_checked !== true) errors.push("err_offer_condo_rule");
      flags.push("flag_parking_condo_rule");
      break;
    }
    case "land_lease": {
      const y = o.lease_years;
      if (y == null || y < 1 || y > legal.leaseMaxYears) errors.push("err_offer_lease_years");
      else if (y > legal.leaseRegisterOverYears) flags.push("flag_lease_must_register");
      if (d.not_spk !== true) errors.push("err_offer_not_spk"); // ที่ ส.ป.ก. ให้เช่าไม่ได้
      break;
    }
    case "sale_leaseback": {
      if (!(typeof d.leaseback_rent_thb === "number" && d.leaseback_rent_thb > 0)) errors.push("err_offer_leaseback_rent");
      if (!(typeof d.leaseback_months === "number" && d.leaseback_months >= 1)) errors.push("err_offer_leaseback_months");
      else if (d.leaseback_months > legal.leaseRegisterOverYears * 12) flags.push("flag_lease_must_register");
      flags.push("flag_leaseback_written");
      break;
    }
    case "best_offer": {
      const c = d.closes_on;
      if (typeof c !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(c)) errors.push("err_offer_closes_on");
      else {
        const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        const max = new Date(Date.now() + 7 * 3600_000 + 90 * 86_400_000).toISOString().slice(0, 10);
        if (c < today || c > max) errors.push("err_offer_closes_on");
      }
      flags.push("flag_best_offer_nonbinding");
      break;
    }
    case "investor_wanted": {
      const r = d.annual_return_pct;
      if (typeof r !== "number" || r <= 0) errors.push("err_offer_return");
      else if (r > MAX_ANNUAL_RETURN_PCT) errors.push("err_offer_return_cap"); // ขายฝาก/จำนอง: ผลตอบแทนไม่เกิน 15%/ปี (พ.ร.บ. 2562)
      if (!(typeof d.term_months === "number" && d.term_months >= 1)) errors.push("err_offer_term");
      if (d.deal_kind !== "sale_with_redemption" && d.deal_kind !== "mortgage") errors.push("err_offer_deal_kind");
      if (d.registered_at_land_office !== true) errors.push("err_offer_registered");
      flags.push("flag_investor_no_custody");
      break;
    }
    case "sale":
      break;
  }
  return { errors, flags };
}
