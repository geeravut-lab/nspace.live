// แปลงแถวประกาศ → อินพุตเอนจินฮวงจุ้ย (ฟังก์ชันบริสุทธิ์)
import type { BuyerProfile } from "./profile-schema";
import type { FengShuiInput, PropertyKind } from "./engine";
import { LAND_SHAPES, type LandShape } from "./data";

export type FsListingRow = {
  property_type: string;
  facing_deg: number | null;
  facing_source: string | null;
  year_built: number | null;
  year_renovated: number | null;
  floor_number: number | null;
  land_shape: string | null;
  fs_flags: string[] | null;
  fs_flags_remedied: string[] | null;
};

const KIND: Record<string, PropertyKind> = {
  condo: "condo", house: "detached_house", townhouse: "townhouse", twin_house: "townhouse", land: "land", shophouse: "shophouse",
  office: "office", retail: "retail", warehouse: "factory", factory: "factory", hotel: "hotel", pool_villa: "pool_villa", other: "detached_house",
};

/** มีข้อมูลฮวงจุ้ยพอจะให้คะแนนหรือไม่ (ไม่ให้คะแนนลอย ๆ ถ้าเจ้าของไม่ได้กรอกอะไรเลย) */
export function hasFengShuiData(r: FsListingRow): boolean {
  return r.facing_deg != null || (r.fs_flags?.length ?? 0) > 0 || r.land_shape != null;
}

export function listingToInput(r: FsListingRow, houseNumber: string | null, profile: BuyerProfile | null, evaluationDate?: string): FengShuiInput {
  const shape = (LAND_SHAPES as readonly string[]).includes(r.land_shape ?? "") ? (r.land_shape as LandShape) : null;
  const src = r.facing_source === "compass" ? "user" : (r.facing_source as FengShuiInput["facingSource"]);
  return {
    propertyType: KIND[r.property_type] ?? "detached_house",
    facingDeg: r.facing_deg,
    facingSource: src ?? undefined,
    buildYear: r.year_built,
    renovationYear: r.year_renovated,
    floorNumber: r.floor_number,
    unitNumber: houseNumber,
    landShape: shape,
    flags: r.fs_flags ?? [],
    flagsRemedied: r.fs_flags_remedied ?? [],
    owner: profile ? { birthDate: profile.birth_date, gender: profile.gender } : null,
    evaluationDate,
  };
}
