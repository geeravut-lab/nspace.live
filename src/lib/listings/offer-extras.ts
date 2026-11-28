// ข้อเสนอรูปแบบใหม่ (เฟส 8) — ช่องเพิ่มเติมของแต่ละชนิด เก็บใน listing_offers.details (jsonb)
import type { OfferType } from "./constants";

export type ExtraKind = "int" | "num" | "bool" | "date" | "select";
export type Extra = { key: string; kind: ExtraKind; label: string; options?: readonly string[] };

export const NEW_OFFER_TYPES = ["coliving", "space_hourly", "parking", "land_lease", "sale_leaseback", "best_offer", "investor_wanted"] as const;

export const EXTRAS: Partial<Record<OfferType, readonly Extra[]>> = {
  coliving: [
    { key: "rooms_total", kind: "int", label: "x_rooms_total" },
    { key: "shared_facilities", kind: "bool", label: "x_shared_facilities" },
  ],
  space_hourly: [
    { key: "min_hours", kind: "int", label: "x_min_hours" },
    { key: "capacity", kind: "int", label: "x_capacity" },
    { key: "no_overnight", kind: "bool", label: "x_no_overnight" },
  ],
  parking: [{ key: "condo_rule_checked", kind: "bool", label: "x_condo_rule_checked" }],
  land_lease: [{ key: "not_spk", kind: "bool", label: "x_not_spk" }],
  sale_leaseback: [
    { key: "leaseback_rent_thb", kind: "num", label: "x_leaseback_rent" },
    { key: "leaseback_months", kind: "int", label: "x_leaseback_months" },
  ],
  best_offer: [{ key: "closes_on", kind: "date", label: "x_closes_on" }],
  investor_wanted: [
    { key: "annual_return_pct", kind: "num", label: "x_annual_return" },
    { key: "term_months", kind: "int", label: "x_term_months" },
    { key: "deal_kind", kind: "select", label: "x_deal_kind", options: ["sale_with_redemption", "mortgage"] },
    { key: "registered_at_land_office", kind: "bool", label: "x_registered" },
  ],
};

export type ExtraValues = Record<string, string>;

export function extrasFromDetails(type: OfferType, d: Record<string, unknown> | null | undefined): ExtraValues {
  const out: ExtraValues = {};
  for (const e of EXTRAS[type] ?? []) {
    const v = d?.[e.key];
    out[e.key] = e.kind === "bool" ? (v === true ? "1" : "") : v == null ? "" : String(v);
  }
  return out;
}

/** ค่าที่พิมพ์ → details (ค่าที่พิมพ์ผิด = NaN → server ปฏิเสธ) */
export function extrasToDetails(type: OfferType, x: ExtraValues): Record<string, number | string | boolean | null> {
  const out: Record<string, number | string | boolean | null> = {};
  for (const e of EXTRAS[type] ?? []) {
    const raw = (x[e.key] ?? "").trim();
    if (e.kind === "bool") out[e.key] = raw === "1";
    else if (raw === "") out[e.key] = null;
    else if (e.kind === "int") out[e.key] = Math.trunc(Number(raw.replace(/,/g, "")));
    else if (e.kind === "num") out[e.key] = Number(raw.replace(/,/g, ""));
    else out[e.key] = raw;
  }
  return out;
}
