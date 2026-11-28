// ค่าคงที่ของประกาศ — ใช้ร่วมกันทั้งฐานข้อมูล (check constraint), ฟอร์ม และหน้าค้นหา
export const PROPERTY_TYPES = ["condo", "house", "townhouse", "twin_house", "land", "shophouse", "office", "retail", "warehouse", "factory", "hotel", "pool_villa", "other"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const SOURCE_TYPES = ["resale", "new_project", "bank_npa", "auction"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const STATUSES = ["draft", "pending_review", "published", "reserved", "sold", "rented", "archived", "rejected", "expired"] as const;
export type ListingStatus = (typeof STATUSES)[number];
/** สถานะที่สาธารณะเปิดดูหน้าทรัพย์ได้ */
export const PUBLIC_STATUSES: readonly ListingStatus[] = ["published", "reserved", "sold", "rented"];
/** สถานะที่ขึ้นผลค้นหา */
export const SEARCHABLE_STATUSES: readonly ListingStatus[] = ["published", "reserved"];

export const OFFER_TYPES = ["sale", "rent", "rent_short", "leasehold", "rent_to_own", "down_transfer", "coliving", "space_hourly", "parking", "land_lease", "sale_leaseback", "best_offer", "investor_wanted"] as const;
export type OfferType = (typeof OFFER_TYPES)[number];
export type PriceUnit = "total" | "month" | "week" | "night" | "year" | "hour" | "day";
export const OFFER_UNIT: Record<OfferType, PriceUnit> = {
  sale: "total", rent: "month", rent_short: "week", leasehold: "total", rent_to_own: "month", down_transfer: "total",
  coliving: "month", space_hourly: "hour", parking: "month", land_lease: "year", sale_leaseback: "total", best_offer: "total", investor_wanted: "total",
};

/** โหมดค้นหา: ซื้อ / เช่า → ชนิดข้อเสนอที่เกี่ยวข้อง */
export const MODES = ["buy", "rent", "invest"] as const;
export type Mode = (typeof MODES)[number];
export const MODE_OFFERS: Record<Mode, readonly OfferType[]> = {
  buy: ["sale", "down_transfer", "rent_to_own", "sale_leaseback", "best_offer"],
  rent: ["rent", "rent_short", "leasehold", "coliving", "space_hourly", "parking", "land_lease"],
  invest: ["investor_wanted"],
};

export const FURNISHED = ["unfurnished", "partly", "fully"] as const;
export const TENURES = ["freehold", "leasehold", "condo_unit", "other"] as const;
export const MEDIA_KINDS = ["image", "video", "tour360", "floorplan", "brochure"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const AMENITIES = [
  "pool", "gym", "security_24h", "cctv", "parking", "garden", "elevator", "sauna", "playground", "coworking",
  "pet_friendly", "smart_home", "solar", "balcony", "river_view", "sea_view", "mountain_view", "city_view", "ev_charger", "maid_room",
] as const;
export type Amenity = (typeof AMENITIES)[number];

export const MAX_IMAGES = 30;
export const MIN_IMAGES_TO_SUBMIT = 3;

/** ช่องกรอกที่เกี่ยวข้องกับแต่ละประเภททรัพย์ (ซ่อนช่องที่ไม่เกี่ยวในฟอร์ม และไม่ตรวจช่องเหล่านั้น) */
export type FieldKey = "usable_area_sqm" | "land_area_sqw" | "bedrooms" | "bathrooms" | "floors" | "floor_number" | "parking" | "year_built" | "furnished" | "foreign_quota" | "facing_deg";
const BASE: FieldKey[] = ["usable_area_sqm", "land_area_sqw", "bedrooms", "bathrooms", "floors", "parking", "year_built", "furnished", "facing_deg"];
const FIELDS: Record<PropertyType, readonly FieldKey[]> = {
  condo: ["usable_area_sqm", "bedrooms", "bathrooms", "floor_number", "parking", "year_built", "furnished", "foreign_quota", "facing_deg"],
  house: BASE,
  townhouse: BASE,
  twin_house: BASE,
  pool_villa: BASE,
  land: ["land_area_sqw", "facing_deg"],
  shophouse: ["usable_area_sqm", "land_area_sqw", "bathrooms", "floors", "parking", "year_built", "facing_deg"],
  office: ["usable_area_sqm", "bathrooms", "floors", "floor_number", "parking", "year_built", "furnished", "facing_deg"],
  retail: ["usable_area_sqm", "bathrooms", "floors", "floor_number", "parking", "year_built", "facing_deg"],
  warehouse: ["usable_area_sqm", "land_area_sqw", "parking", "year_built", "facing_deg"],
  factory: ["usable_area_sqm", "land_area_sqw", "parking", "year_built", "facing_deg"],
  hotel: ["usable_area_sqm", "land_area_sqw", "bedrooms", "floors", "parking", "year_built", "facing_deg"],
  other: ["usable_area_sqm", "land_area_sqw", "bedrooms", "bathrooms", "floors", "parking", "year_built", "furnished", "facing_deg"],
};
export function fieldsFor(type: PropertyType): readonly FieldKey[] {
  return FIELDS[type];
}
export function hasField(type: PropertyType, f: FieldKey): boolean {
  return FIELDS[type].includes(f);
}

export const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
