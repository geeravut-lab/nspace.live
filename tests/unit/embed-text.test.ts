import { describe, expect, it } from "vitest";
import { embeddingHash, listingEmbeddingText, pickSemantic } from "@/lib/ai/embed-text";

const base = { title_th: "บ้านสวน", title_en: "Garden house", description_th: "เงียบสงบ ติดคลอง", description_en: "Quiet by the canal", property_type: "house", province: "krabi", district: "เมือง", bedrooms: 3, usable_area_sqm: 120 };
describe("embedding text", () => {
  it("contains only public listing facts (no owner/contact fields exist in the input type)", () => {
    const t = listingEmbeddingText({ ...base, offers: [{ offer_type: "sale", price_thb: 3_500_000 }], amenities: ["pool"] });
    expect(t).toContain("บ้านสวน"); expect(t).toContain("type:house"); expect(t).toContain("sale:3500000"); expect(t).toContain("pool");
  });
  it("is stable and changes with the content", () => {
    expect(embeddingHash(listingEmbeddingText(base))).toBe(embeddingHash(listingEmbeddingText({ ...base })));
    expect(embeddingHash(listingEmbeddingText(base))).not.toBe(embeddingHash(listingEmbeddingText({ ...base, description_th: "เปลี่ยน" })));
  });
  it("is length-bounded", () => { expect(listingEmbeddingText({ ...base, description_th: "ก".repeat(9000) }).length).toBeLessThanOrEqual(4000); });
});
describe("pickSemantic", () => {
  const rows = [{ id: "a", score: 0.82 }, { id: "b", score: 0.78 }, { id: "c", score: 0.6 }, { id: "d", score: 0.3 }];
  it("keeps only close results within a band of the best", () => { expect(pickSemantic(rows).map((r) => r.id)).toEqual(["a", "b"]); });
  it("returns nothing when even the best is weak (no nonsense matches)", () => { expect(pickSemantic([{ id: "x", score: 0.4 }])).toEqual([]); expect(pickSemantic([])).toEqual([]); });
  it("caps the count", () => { expect(pickSemantic(Array.from({ length: 10 }, (_, i) => ({ id: String(i), score: 0.9 })), { max: 3 })).toHaveLength(3); });
});
