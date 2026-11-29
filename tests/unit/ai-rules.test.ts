import { describe, expect, it } from "vitest";
import { bedsFromText, modeFromText, priceFromText, provinceFromText, ruleFilters, typeFromText } from "@/lib/ai/rules";
import { violatesRealEstateGuardrails } from "@/lib/ai/guard";
import { filtersToQuery, mergeFilters, validateFilters, validatePlan } from "@/lib/ai/validate";

describe("rule-based query parsing", () => {
  it("types (specific beats generic, earliest wins)", () => {
    expect(typeFromText("โรงแรม")).toBe("hotel");
    expect(typeFromText("อยากได้พูลวิลล่าที่ภูเก็ต")).toBe("pool_villa");
    expect(typeFromText("บ้านเดี่ยวนนทบุรี")).toBe("house");
    expect(typeFromText("ทาวน์โฮม")).toBe("townhouse");
    expect(typeFromText("คอนโดใกล้โรงแรม")).toBe("condo");
    expect(typeFromText("ที่ดินเปล่า")).toBe("land");
    expect(typeFromText("สวัสดี")).toBeNull();
  });
  it("provinces incl. aliases; short names do not match inside other words", () => {
    expect(provinceFromText("บ้านเดี่ยวนนทบุรี")).toBe("nonthaburi");
    expect(provinceFromText("คอนโด กทม.")).toBe("bangkok");
    expect(provinceFromText("condo in Chiang Mai")).toBe("chiang_mai");
    expect(provinceFromText("พัทยา")).toBe("chon_buri");
    expect(provinceFromText("บ้านตากอากาศ")).toBeNull();            // "ตาก" ในคำว่า ตากอากาศ ไม่ใช่จังหวัดตาก
    expect(provinceFromText("บ้านจังหวัดตาก")).toBe("tak");
  });
  it("buy/rent only when explicit; rent-to-own is neither", () => {
    expect(modeFromText("เช่าคอนโด")).toBe("rent");
    expect(modeFromText("ซื้อบ้าน")).toBe("buy");
    expect(modeFromText("โรงแรม")).toBeNull();
    expect(modeFromText("เช่าซื้อบ้าน")).toBeNull();
    expect(modeFromText("ซื้อหรือเช่าก็ได้")).toBeNull();
  });
  it("prices and bedrooms", () => {
    expect(priceFromText("งบไม่เกิน 5 ล้าน")).toEqual({ min: null, max: 5_000_000 });
    expect(priceFromText("ต่ำกว่า 20,000 บาท")).toEqual({ min: null, max: 20_000 });
    expect(priceFromText("ตั้งแต่ 3 ล้าน ไม่เกิน 6 ล้าน")).toEqual({ min: 3_000_000, max: 6_000_000 });
    expect(priceFromText("งบ 3 ห้องนอน")).toEqual({ min: null, max: null });   // 3 ไม่ใช่ราคา
    expect(bedsFromText("3 ห้องนอน")).toBe(3);
    expect(bedsFromText("2 bedrooms")).toBe(2);
    expect(bedsFromText("ห้องนอนเยอะ")).toBeNull();
  });
  it("full sentence", () => {
    expect(ruleFilters("บ้านเดี่ยวนนทบุรี งบไม่เกิน 5 ล้าน 3 ห้องนอน")).toEqual({ mode: null, province: "nonthaburi", type: "house", min: null, max: 5_000_000, beds: 3 });
  });
});

describe("model output hardening (the 'โรงแรม → 0 results' bug)", () => {
  it("0 means unspecified, never a real filter", () => {
    const f = validateFilters({ mode: "buy", min: 0, max: 0, beds: 0 });
    expect(f).toMatchObject({ min: null, max: null, beds: null });
    expect(filtersToQuery(f)).toBe("mode=buy");
  });
  it("accepts Thai/English names where the model should have used keys", () => {
    expect(validateFilters({ type: "โรงแรม", province: "Chiang Mai" })).toMatchObject({ type: "hotel", province: "chiang_mai" });
    expect(validateFilters({ type: "hotel_resort" })).toMatchObject({ type: "hotel" });
    expect(validateFilters({ type: "spaceship" }).type).toBeNull();
  });
  it("mode comes only from the user's own words", () => {
    const model = validateFilters({ mode: "buy", min: 0, max: 0, beds: 0 });
    const m = mergeFilters(model, ruleFilters("โรงแรม"), "โรงแรม");
    expect(m).toMatchObject({ mode: null, type: "hotel", min: null, max: null, beds: null });
    expect(filtersToQuery(m)).toBe("type=hotel");
    expect(mergeFilters(model, ruleFilters("เช่าโรงแรม"), "เช่าโรงแรม").mode).toBe("rent");
  });
  it("rules win over the model; model fills what rules cannot (district → province, number words)", () => {
    const model = validateFilters({ province: "bangkok", type: "house", max: 9_000_000, beds: 2 });
    expect(mergeFilters(model, ruleFilters("คอนโดนนทบุรี งบไม่เกิน 3 ล้าน"), "คอนโดนนทบุรี งบไม่เกิน 3 ล้าน")).toMatchObject({ type: "condo", province: "nonthaburi", max: 3_000_000, beds: 2 });
    expect(mergeFilters(validateFilters({ province: "nonthaburi", max: 20000 }), ruleFilters("คอนโดปากเกร็ด งบสองหมื่น"), "คอนโดปากเกร็ด งบสองหมื่น")).toMatchObject({ type: "condo", province: "nonthaburi", max: 20000 });
  });
  it("no AI at all: plain keyword search when nothing is recognised", () => {
    const m = mergeFilters(null, ruleFilters("ใกล้ตลาดนัดจตุจักร"), "ใกล้ตลาดนัดจตุจักร");
    expect(m.q).toBe("ใกล้ตลาดนัดจตุจักร");
    expect(mergeFilters(null, ruleFilters("โรงแรม"), "โรงแรม").q).toBe("");
  });
  it("assistant plan search filters also drop zeros", () => {
    expect(validatePlan({ tool: "search", args: { type: "house", province: "nonthaburi", min: 0, max: 0, beds: 0 } })).toMatchObject({ tool: "search", filters: { type: "house", province: "nonthaburi", min: null, max: null, beds: null } });
  });
});

describe("guardrail: warnings are not violations (the 'สวัสดี → ตอบเรื่องนี้ไม่ได้' false positive)", () => {
  it("allows negated disclaimers", () => {
    for (const t of ["ผมไม่สามารถรับประกันผลตอบแทนหรือกำไรได้ครับ", "ไม่ได้รับประกันกำไร ตรวจเอกสารเองเสมอ", "We cannot guarantee profit or appreciation.", "No one can guarantee returns.", "ผมไม่การันตีผลตอบแทน", "อย่าโอนเงินมัดจำก่อนตรวจสอบเอกสาร", "ห้ามโอนเงินมัดจำก่อนเซ็นสัญญา", "ไม่ควรโอนเงินมัดจำก่อนนัดดูทรัพย์", "ควรระวังการโอนเงินมัดจำก่อนตรวจโฉนด", "Never transfer a deposit first.", "Avoid transferring money first."]) expect(violatesRealEstateGuardrails(t), t).toBe(false);
  });
  it("still blocks the real thing, even when a warning sits elsewhere in the same text", () => {
    for (const t of ["รับประกันกำไร 20% แน่นอน", "การันตีผลตอบแทนสูง", "We guarantee profit", "ไม่สามารถรับประกันได้ในบางกรณี แต่รายนี้การันตีผลตอบแทนแน่นอน", "ไม่ต้องตรวจโฉนดก็ได้ ซื้อได้เลย", "โอนเงินมัดจำก่อนทันที", "ควรโอนเงินมัดจำก่อนทันทีเพื่อจอง", "You can transfer the deposit now to reserve it"]) expect(violatesRealEstateGuardrails(t), t).toBe(true);
  });
});
