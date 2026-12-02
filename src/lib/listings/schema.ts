// Schema ตรวจข้อมูลที่ผู้ใช้ส่งมา (zod) + ตรวจความพร้อมก่อนส่งตรวจ — ฟังก์ชันบริสุทธิ์
import { z } from "zod";

// CSP ไม่อนุญาต eval: ปิดการคอมไพล์ schema ด้วย new Function (ไม่ได้ลดความถูกต้อง แค่ช้าลงเล็กน้อย)
z.config({ jitless: true });
import { AMENITIES, FURNISHED, MAX_IMAGES, MIN_IMAGES_TO_SUBMIT, OFFER_TYPES, PROPERTY_TYPES, SOURCE_TYPES, TENURES, hasField, type PropertyType } from "./constants";
import { checkOffer, type LegalConfig, type OfferInput, DEFAULT_LEGAL } from "./legal";
import { FLAG_BY_ID, LAND_SHAPES } from "@/lib/fengshui/data";
import { isProvinceKey, THAILAND_BOUNDS } from "@/lib/geo/provinces";

const text = (max: number) =>
  z.preprocess((v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim()) : v), z.string().max(max).nullable());
const noMarkup = (s: string | null) => s === null || !/[<>]/.test(s);
const num = (min: number, max: number, int = false) => {
  const base = z.number().min(min).max(max);
  return (int ? base.int() : base).nullable();
};

export const listingPatchSchema = z
  .object({
    property_type: z.enum(PROPERTY_TYPES),
    source_type: z.enum(SOURCE_TYPES),
    title_th: text(140).refine(noMarkup),
    title_en: text(140).refine(noMarkup),
    title_zh: text(140).refine(noMarkup).optional(),
    description_th: text(6000).refine(noMarkup),
    description_en: text(6000).refine(noMarkup),
    description_zh: text(6000).refine(noMarkup).optional(),
    province: z.preprocess((v) => (v === "" ? null : v), z.string().refine(isProvinceKey).nullable()),
    district: text(80).refine(noMarkup),
    subdistrict: text(80).refine(noMarkup),
    project_name: text(120).refine(noMarkup),
    lat: num(THAILAND_BOUNDS.latMin, THAILAND_BOUNDS.latMax),
    lng: num(THAILAND_BOUNDS.lngMin, THAILAND_BOUNDS.lngMax),
    location_precision: z.enum(["exact", "approx"]),
    usable_area_sqm: num(1, 10_000_000),
    land_area_sqw: num(0.1, 100_000_000),
    bedrooms: num(0, 50, true),
    bathrooms: num(0, 50, true),
    floors: num(1, 200, true),
    floor_number: num(0, 200, true),
    parking: num(0, 100, true),
    facing_deg: num(0, 359, true),
    year_built: num(1900, 2100, true),
    year_renovated: num(1900, 2100, true),
    furnished: z.enum(FURNISHED).nullable(),
    tenure: z.enum(TENURES).nullable(),
    foreign_quota: z.boolean().nullable(),
    amenities: z.array(z.enum(AMENITIES)).max(40),
    flood_risk: z.enum(["none", "minor", "major", "unknown"]).nullable(),
    noise_level: z.enum(["quiet", "moderate", "loud"]).nullable(),
    building_condition: z.enum(["new", "good", "fair", "needs_repair"]).nullable(),
    monthly_fee_thb: num(0, 10_000_000),
    land_shape: z.enum(LAND_SHAPES).nullable(),
    fs_flags: z.array(z.string().refine((id) => FLAG_BY_ID.has(id))).max(100),
    fs_flags_remedied: z.array(z.string().refine((id) => FLAG_BY_ID.has(id))).max(100),
    facing_source: z.enum(["door", "balcony", "road", "user", "compass"]).nullable(),
    show_fengshui: z.boolean(), show_compass: z.boolean(), show_ai_analysis: z.boolean(), show_avatar: z.boolean(),
    // ส่วนตัว (เก็บใน listing_private)
    address_line: text(200).refine(noMarkup),
    house_number: text(40).refine(noMarkup),
  })
  .partial()
  .strict();
export type ListingPatch = z.infer<typeof listingPatchSchema>;

const money = z.number().positive().lt(1e11);
const detailsSchema = z
  .object({
    option_price_thb: money.nullable(),
    rent_credit_pct: z.number().min(0).max(100).nullable(),
    option_months: z.number().int().min(1).max(120).nullable(),
    down_paid_thb: money.nullable(),
    remaining_thb: z.number().min(0).lt(1e11).nullable(),
    project_name: text(120).refine(noMarkup),
    yearly_price_thb: money.nullable(),
    rooms_total: z.number().int().min(1).max(500).nullable(),
    shared_facilities: z.boolean(),
    min_hours: z.number().int().min(1).max(720).nullable(),
    capacity: z.number().int().min(1).max(100000).nullable(),
    no_overnight: z.boolean(),
    condo_rule_checked: z.boolean(),
    not_spk: z.boolean(),
    leaseback_rent_thb: money.nullable(),
    leaseback_months: z.number().int().min(1).max(600).nullable(),
    closes_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    annual_return_pct: z.number().min(0).max(100).nullable(),
    term_months: z.number().int().min(1).max(600).nullable(),
    deal_kind: z.enum(["sale_with_redemption", "mortgage"]).nullable(),
    registered_at_land_office: z.boolean(),
  })
  .partial()
  .strict();

export const offerInputSchema = z
  .object({
    offer_type: z.enum(OFFER_TYPES),
    price_thb: money,
    price_unit: z.enum(["total", "month", "week", "night", "year", "hour", "day"]).optional(),
    negotiable: z.boolean().optional(),
    deposit_months: z.number().min(0).max(24).nullable().optional(),
    advance_months: z.number().min(0).max(24).nullable().optional(),
    min_term_months: z.number().int().min(1).max(600).nullable().optional(),
    min_term_days: z.number().int().min(1).max(400).nullable().optional(),
    lease_years: z.number().int().min(1).max(99).nullable().optional(),
    details: detailsSchema.optional(),
    license_kind: z.enum(["hotel_license", "notification"]).nullable().optional(),
    license_no: text(40).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const offersSchema = z.array(offerInputSchema).max(OFFER_TYPES.length).superRefine((arr, ctx) => {
  const seen = new Set<string>();
  for (const o of arr) {
    if (seen.has(o.offer_type)) ctx.addIssue({ code: "custom", message: "duplicate_offer_type" });
    seen.add(o.offer_type);
  }
});

/** รวมการตรวจทุกข้อเสนอ → {errors (ต้องแก้), flags (เก็บให้ทีมงาน)} */
export function checkOffers(offers: OfferInput[], legal: LegalConfig = DEFAULT_LEGAL) {
  const errors: { type: string; code: string }[] = [];
  const flags = new Set<string>();
  for (const o of offers) {
    const r = checkOffer(o, legal);
    for (const code of r.errors) errors.push({ type: o.offer_type, code });
    for (const f of r.flags) flags.add(f);
  }
  return { errors, flags: [...flags] };
}

/** ความพร้อมก่อนส่งตรวจ/เผยแพร่ — คืนรหัส problem_* ที่ยังขาด (ว่าง = พร้อม) */
export function submitProblems(input: {
  listing: {
    property_type: PropertyType;
    title_th: string | null; title_en: string | null;
    description_th: string | null; description_en: string | null;
    province: string | null; lat: number | null; lng: number | null;
    usable_area_sqm: number | null; land_area_sqw: number | null;
  };
  activeOffers: OfferInput[];
  imageCount: number;
  legal?: LegalConfig;
}): string[] {
  const l = input.listing;
  const out: string[] = [];
  const long = (a: string | null, b: string | null, n: number) => (a?.length ?? 0) >= n || (b?.length ?? 0) >= n;
  if (!long(l.title_th, l.title_en, 8)) out.push("problem_title");
  if (!long(l.description_th, l.description_en, 40)) out.push("problem_description");
  if (!l.province) out.push("problem_province");
  if (l.lat == null || l.lng == null) out.push("problem_location");
  const needsArea = hasField(l.property_type, "usable_area_sqm") || hasField(l.property_type, "land_area_sqw");
  if (needsArea && !l.usable_area_sqm && !l.land_area_sqw) out.push("problem_area");
  if (input.activeOffers.length === 0) out.push("problem_offer");
  else {
    const r = checkOffers(input.activeOffers, input.legal ?? DEFAULT_LEGAL);
    if (r.errors.length) out.push("problem_offer_invalid");
  }
  if (input.imageCount < MIN_IMAGES_TO_SUBMIT) out.push("problem_images");
  if (input.imageCount > MAX_IMAGES) out.push("problem_images_max");
  return out;
}

/** พิกัดสาธารณะ: เลือก "ประมาณ" = ปัดเหลือ 3 ตำแหน่ง (~110 ม.) เพื่อไม่เปิดเผยตำแหน่งจริง */
export function publicCoord(v: number, precision: "exact" | "approx"): number {
  return precision === "exact" ? Number(v.toFixed(6)) : Number(v.toFixed(3));
}
