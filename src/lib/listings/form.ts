// สถานะฟอร์มของตัวแก้ไขประกาศ (ค่าตัวเลขเป็นสตริงเพื่อให้พิมพ์ได้ลื่น) ↔ patch ที่ส่งให้ server — ฟังก์ชันบริสุทธิ์
import type { ListingRow, OfferRow, PrivateRow } from "./types";
import { OFFER_TYPES, OFFER_UNIT, type OfferType, type PropertyType, type SourceType } from "./constants";
import type { OfferInput } from "./legal";
import { EXTRAS, extrasFromDetails, extrasToDetails, type ExtraValues } from "./offer-extras";
import type { ListingPatch } from "./schema";

export type Form = {
  property_type: PropertyType; source_type: SourceType;
  province: string; district: string; subdistrict: string; project_name: string; address_line: string; house_number: string;
  lat: number | null; lng: number | null; location_precision: "exact" | "approx";
  usable_area_sqm: string; land_area_sqw: string; bedrooms: string; bathrooms: string; floors: string; floor_number: string; parking: string;
  facing_deg: string; year_built: string; year_renovated: string;
  furnished: string; tenure: string; foreign_quota: "" | "yes" | "no"; amenities: string[];
  title_th: string; title_en: string; title_zh: string; description_th: string; description_en: string; description_zh: string;
  flood_risk: string; noise_level: string; building_condition: string; monthly_fee_thb: string;
  land_shape: string; fs_flags: string[]; fs_flags_remedied: string[]; facing_source: string;
  show_fengshui: boolean; show_compass: boolean; show_ai_analysis: boolean; show_avatar: boolean;
};

export type OfferForm = {
  enabled: boolean; price: string; negotiable: boolean;
  deposit: string; advance: string; min_term_months: string; min_term_days: string; lease_years: string; price_unit: "week" | "night";
  option_price: string; rent_credit: string; option_months: string; down_paid: string; remaining: string;
  license_kind: "" | "hotel_license" | "notification"; license_no: string; license_status: "none" | "pending" | "verified" | "rejected";
  x: ExtraValues; unit2: "hour" | "day";
};
export type OffersForm = Record<OfferType, OfferForm>;

const s = (v: unknown) => (v == null ? "" : String(v));

export function formFromListing(l: ListingRow, p: PrivateRow | null): Form {
  return {
    property_type: l.property_type, source_type: l.source_type,
    province: s(l.province), district: s(l.district), subdistrict: s(l.subdistrict), project_name: s(l.project_name),
    address_line: s(p?.address_line), house_number: s(p?.house_number),
    lat: p?.lat_exact ?? l.lat, lng: p?.lng_exact ?? l.lng, location_precision: l.location_precision,
    usable_area_sqm: s(l.usable_area_sqm), land_area_sqw: s(l.land_area_sqw), bedrooms: s(l.bedrooms), bathrooms: s(l.bathrooms),
    floors: s(l.floors), floor_number: s(l.floor_number), parking: s(l.parking), facing_deg: s(l.facing_deg),
    year_built: s(l.year_built), year_renovated: s(l.year_renovated),
    furnished: s(l.furnished), tenure: s(l.tenure), foreign_quota: l.foreign_quota == null ? "" : l.foreign_quota ? "yes" : "no",
    amenities: l.amenities ?? [],
    flood_risk: s(l.flood_risk), noise_level: s(l.noise_level), building_condition: s(l.building_condition), monthly_fee_thb: s(l.monthly_fee_thb),
    land_shape: s(l.land_shape), fs_flags: l.fs_flags ?? [], fs_flags_remedied: l.fs_flags_remedied ?? [], facing_source: s(l.facing_source),
    show_fengshui: l.show_fengshui !== false, show_compass: l.show_compass !== false, show_ai_analysis: l.show_ai_analysis !== false, show_avatar: l.show_avatar !== false,
    title_th: s(l.title_th), title_en: s(l.title_en), title_zh: s(l.title_zh), description_th: s(l.description_th), description_en: s(l.description_en), description_zh: s(l.description_zh),
  };
}

const num = (v: string): number | null => {
  const t = v.trim().replace(/,/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const int = (v: string) => {
  const n = num(v);
  return n == null || Number.isNaN(n) ? n : Math.trunc(n);
};
const txt = (v: string) => (v.trim() === "" ? null : v.trim());

/** ฟอร์ม → patch ที่ schema ฝั่ง server ยอมรับ (ค่าที่พิมพ์ผิด = NaN → server ปฏิเสธ) */
export function toPatch(f: Form): ListingPatch {
  return {
    property_type: f.property_type, source_type: f.source_type,
    province: txt(f.province), district: txt(f.district), subdistrict: txt(f.subdistrict), project_name: txt(f.project_name),
    address_line: txt(f.address_line), house_number: txt(f.house_number),
    lat: f.lat, lng: f.lng, location_precision: f.location_precision,
    usable_area_sqm: num(f.usable_area_sqm), land_area_sqw: num(f.land_area_sqw),
    bedrooms: int(f.bedrooms), bathrooms: int(f.bathrooms), floors: int(f.floors), floor_number: int(f.floor_number), parking: int(f.parking),
    facing_deg: int(f.facing_deg), year_built: int(f.year_built), year_renovated: int(f.year_renovated),
    furnished: (txt(f.furnished) as ListingPatch["furnished"]) ?? null, tenure: (txt(f.tenure) as ListingPatch["tenure"]) ?? null,
    foreign_quota: f.foreign_quota === "" ? null : f.foreign_quota === "yes",
    amenities: f.amenities as ListingPatch["amenities"],
    flood_risk: (txt(f.flood_risk) as ListingPatch["flood_risk"]) ?? null, noise_level: (txt(f.noise_level) as ListingPatch["noise_level"]) ?? null,
    building_condition: (txt(f.building_condition) as ListingPatch["building_condition"]) ?? null, monthly_fee_thb: num(f.monthly_fee_thb),
    land_shape: (txt(f.land_shape) as ListingPatch["land_shape"]) ?? null, fs_flags: f.fs_flags, fs_flags_remedied: f.fs_flags_remedied.filter((id) => f.fs_flags.includes(id)),
    facing_source: (txt(f.facing_source) as ListingPatch["facing_source"]) ?? null,
    show_fengshui: f.show_fengshui, show_compass: f.show_compass, show_ai_analysis: f.show_ai_analysis, show_avatar: f.show_avatar,
    title_th: txt(f.title_th), title_en: txt(f.title_en), title_zh: txt(f.title_zh), description_th: txt(f.description_th), description_en: txt(f.description_en), description_zh: txt(f.description_zh),
  };
}

const emptyOffer = (): OfferForm => ({
  enabled: false, price: "", negotiable: false, deposit: "", advance: "", min_term_months: "", min_term_days: "", lease_years: "", price_unit: "week",
  option_price: "", rent_credit: "", option_months: "", down_paid: "", remaining: "", license_kind: "", license_no: "", license_status: "none", x: {}, unit2: "hour",
});

export function offersFromRows(rows: OfferRow[]): OffersForm {
  const out = Object.fromEntries(OFFER_TYPES.map((t) => [t, emptyOffer()])) as OffersForm;
  for (const r of rows) {
    const d = (r.details ?? {}) as Record<string, unknown>;
    out[r.offer_type] = {
      enabled: r.active, price: s(r.price_thb), negotiable: r.negotiable,
      deposit: s(r.deposit_months), advance: s(r.advance_months), min_term_months: s(r.min_term_months), min_term_days: s(r.min_term_days), lease_years: s(r.lease_years),
      price_unit: r.price_unit === "night" ? "night" : "week", x: extrasFromDetails(r.offer_type, d), unit2: r.price_unit === "day" ? "day" : "hour",
      option_price: s(d.option_price_thb), rent_credit: s(d.rent_credit_pct), option_months: s(d.option_months), down_paid: s(d.down_paid_thb), remaining: s(d.remaining_thb),
      license_kind: r.license_kind ?? "", license_no: s(r.license_no), license_status: r.license_status,
    };
  }
  return out;
}

/** เฉพาะข้อเสนอที่เปิดอยู่ → OfferInput (ส่งไปบันทึก/ตรวจ) */
export function offersToInputs(f: OffersForm): OfferInput[] {
  const out: OfferInput[] = [];
  for (const type of OFFER_TYPES) {
    const o = f[type];
    if (!o.enabled) continue;
    const price = num(o.price);
    const base: OfferInput = { offer_type: type, price_thb: price == null || Number.isNaN(price) ? 0 : price, negotiable: o.negotiable, active: true };
    if (type === "rent") Object.assign(base, { deposit_months: num(o.deposit), advance_months: num(o.advance), min_term_months: int(o.min_term_months) });
    if (type === "rent_short") Object.assign(base, { price_unit: o.price_unit, min_term_days: int(o.min_term_days), license_kind: o.license_kind || null, license_no: txt(o.license_no) });
    if (type === "leasehold") Object.assign(base, { lease_years: int(o.lease_years) });
    if (type === "rent_to_own") Object.assign(base, { min_term_months: int(o.min_term_months), details: { option_price_thb: num(o.option_price), rent_credit_pct: num(o.rent_credit), option_months: int(o.option_months) } });
    if (type === "down_transfer") Object.assign(base, { details: { down_paid_thb: num(o.down_paid), remaining_thb: num(o.remaining) } });
    if (EXTRAS[type]) Object.assign(base, { details: extrasToDetails(type, o.x) });
    if (type === "space_hourly") base.price_unit = o.unit2;
    if (type === "land_lease") base.lease_years = int(o.lease_years);
    out.push(base);
  }
  return out;
}

/** ส่งไป server: ตัดค่า NaN/ว่างออก ให้เป็น null */
export function cleanOffersForSave(inputs: OfferInput[]) {
  return inputs.map((o) => ({
    ...o,
    price_unit: o.offer_type === "rent_short" || o.offer_type === "space_hourly" ? o.price_unit : OFFER_UNIT[o.offer_type],
    details: o.details ? Object.fromEntries(Object.entries(o.details).map(([k, v]) => [k, typeof v === "number" && Number.isNaN(v) ? null : v])) : undefined,
  }));
}
