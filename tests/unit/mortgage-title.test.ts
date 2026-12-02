import { describe, expect, it } from "vitest";
import { mortgageTitleKey } from "@/components/calc/ListingMortgage";
import { PROPERTY_TYPES } from "@/lib/listings/constants";
import { DICTS } from "@/lib/i18n/dict";
import { zhDict } from "@/lib/i18n/dict-zh";

describe("หัวข้อวางแผนการเงินตามประเภททรัพย์", () => {
  it("ทุกประเภททรัพย์ได้หัวข้อที่มีคำแปลครบ th/en/zh", () => {
    for (const ty of PROPERTY_TYPES) {
      const k = mortgageTitleKey(ty);
      expect((DICTS.th as Record<string, string>)[k], `${ty} th`).toBeTruthy();
      expect((DICTS.en as Record<string, string>)[k], `${ty} en`).toBeTruthy();
      expect(zhDict[k], `${ty} zh`).toBeTruthy();
    }
  });
  it("บ้าน = บ้านหลังใหม่ · ที่อื่นไม่พูดว่าบ้าน", () => {
    expect(mortgageTitleKey("house")).toBe("m12_title");
    expect(mortgageTitleKey("pool_villa")).toBe("m12_title");
    for (const ty of ["condo", "land", "shophouse", "office", "retail", "warehouse", "factory", "hotel", "other"]) {
      const k = mortgageTitleKey(ty);
      expect(k).not.toBe("m12_title");
      expect((DICTS.th as Record<string, string>)[k]).not.toContain("บ้านหลังใหม่");
      expect((DICTS.en as Record<string, string>)[k]).not.toMatch(/home/i);
    }
    expect(mortgageTitleKey(null)).toBe("m12_title_generic");
  });
});
