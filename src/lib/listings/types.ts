import type { MatchBadge } from "@/lib/fengshui/badge";
import type { ListingStatus, MediaKind, OfferType, PriceUnit, PropertyType, SourceType } from "./constants";

export type ListingRow = {
  id: string; slug: string; owner_id: string; created_by: string;
  property_type: PropertyType; source_type: SourceType; status: ListingStatus;
  deleted_at: string | null; submitted_at: string | null; published_at: string | null; last_confirmed_at: string | null;
  reviewed_by: string | null; reviewed_at: string | null; review_note: string | null; legal_flags: string[];
  off_market?: boolean; boost_until?: string | null;
  title_th: string | null; title_en: string | null; description_th: string | null; description_en: string | null;
  title_zh?: string | null; description_zh?: string | null;
  province: string | null; district: string | null; subdistrict: string | null; project_name: string | null;
  lat: number | null; lng: number | null; location_precision: "exact" | "approx";
  usable_area_sqm: number | null; land_area_sqw: number | null; bedrooms: number | null; bathrooms: number | null;
  floors: number | null; floor_number: number | null; parking: number | null; facing_deg: number | null;
  year_built: number | null; year_renovated: number | null; furnished: "unfurnished" | "partly" | "fully" | null;
  tenure: "freehold" | "leasehold" | "condo_unit" | "other" | null; foreign_quota: boolean | null;
  amenities: string[]; attributes: Record<string, unknown>;
  title_verified_at: string | null; flood_risk: string | null; noise_level: string | null; building_condition: string | null; monthly_fee_thb: number | null;
  land_shape: string | null; fs_flags: string[]; fs_flags_remedied: string[]; facing_source: string | null;
  min_sale_thb: number | null; min_rent_thb: number | null;
  show_fengshui?: boolean; show_compass?: boolean; show_ai_analysis?: boolean; show_avatar?: boolean;
  created_at: string; updated_at: string;
};

export type PrivateRow = {
  listing_id: string; address_line: string | null; house_number: string | null;
  lat_exact: number | null; lng_exact: number | null; internal_note: string | null;
};

export type OfferRow = {
  id: string; listing_id: string; offer_type: OfferType; price_thb: number; price_unit: PriceUnit; negotiable: boolean;
  deposit_months: number | null; advance_months: number | null; min_term_months: number | null; min_term_days: number | null;
  lease_years: number | null; details: Record<string, unknown>;
  license_kind: "hotel_license" | "notification" | null; license_no: string | null;
  license_status: "none" | "pending" | "verified" | "rejected"; license_checked_at: string | null;
  legal_flags: string[]; active: boolean;
};

export type MediaRow = {
  id: string; listing_id: string; kind: MediaKind; storage_path: string | null; thumb_path: string | null; url: string | null;
  sort_order: number; is_cover: boolean; caption_th: string | null; caption_en: string | null;
  width: number | null; height: number | null;
};

export type CardData = {
  id: string; slug: string; title: string; province: string | null; district: string | null;
  property_type: PropertyType; source_type: SourceType; status: ListingStatus;
  bedrooms: number | null; bathrooms: number | null; usable_area_sqm: number | null; land_area_sqw: number | null;
  lat: number | null; lng: number | null;
  cover: string | null; imageCount: number;
  offers: { offer_type: OfferType; price_thb: number; price_unit: PriceUnit; negotiable: boolean }[];
  published_at: string | null; updated_at: string; legal_flags?: string[];
  match?: MatchBadge;
  featured?: boolean;
};
