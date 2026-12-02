import { describe, expect, it } from "vitest";
import { facingKind, sectionOn } from "@/lib/listings/facing";
import { PROPERTY_TYPES } from "@/lib/listings/constants";
import { formFromListing, toPatch } from "@/lib/listings/form";
import { listingPatchSchema } from "@/lib/listings/schema";
import { enP12, thP12 } from "@/lib/i18n/dict-p12";
import type { ListingRow } from "@/lib/listings/types";

describe("per-listing sections and type-aware facing wording", () => {
  it("every property type maps to a facing kind with its own wording (th + en, no 'house' wording for land/condo/warehouse)", () => {
    const kinds = new Set(PROPERTY_TYPES.map(facingKind));
    expect([...kinds].sort()).toEqual(["building", "condo", "house", "land", "other", "warehouse"]);
    expect(facingKind("pool_villa")).toBe("house");
    expect(facingKind("factory")).toBe("warehouse");
    expect(facingKind(null)).toBe("other");
    for (const k of kinds) for (const part of ["title", "listed", "how", "close", "fact", "gold"]) {
      const key = `fck_${k}_${part}` as keyof typeof thP12;
      expect(thP12[key], key).toBeTruthy(); expect(enP12[key], key).toBeTruthy();
    }
    for (const k of ["condo", "building", "warehouse", "land", "other"]) {
      expect(thP12[`fck_${k}_title` as keyof typeof thP12]).not.toContain("หน้าบ้าน");
      expect(thP12[`fck_${k}_fact` as keyof typeof thP12]).not.toContain("หน้าบ้าน");
    }
    expect(thP12.fck_condo_title).toContain("ห้อง"); expect(thP12.fck_warehouse_title).toContain("โกดัง"); expect(thP12.fck_land_title).toContain("ที่ดิน");
    expect(thP12.fck_house_title).toContain("หน้าบ้าน");
  });
  it("sections default to ON; only an explicit false hides (migration-tolerant)", () => {
    expect(sectionOn({}, "show_fengshui")).toBe(true);
    expect(sectionOn({ show_fengshui: null }, "show_fengshui")).toBe(true);
    expect(sectionOn({ show_ai_analysis: false }, "show_ai_analysis")).toBe(false);
    expect(sectionOn({ show_ai_analysis: false }, "show_avatar")).toBe(true);
  });
  it("the form carries the four switches both ways and the patch schema accepts them (and nothing else new)", () => {
    const row = { property_type: "house", source_type: "resale", location_precision: "approx", amenities: [], fs_flags: [], fs_flags_remedied: [], show_compass: false } as unknown as ListingRow;
    const f = formFromListing(row, null);
    expect([f.show_fengshui, f.show_compass, f.show_ai_analysis, f.show_avatar]).toEqual([true, false, true, true]);
    const patch = toPatch(f);
    expect(patch).toMatchObject({ show_fengshui: true, show_compass: false, show_ai_analysis: true, show_avatar: true });
    expect(listingPatchSchema.safeParse({ show_avatar: false }).success).toBe(true);
    expect(listingPatchSchema.safeParse({ show_avatar: "no" }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ show_everything: true }).success).toBe(false);
  });
});
