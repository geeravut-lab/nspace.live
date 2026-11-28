import { describe, expect, it } from "vitest";
import { BRANCHES, bestDays, clashes, dayPillar, julianDay, monthBranch, nearMonthBoundary, officerOf, rateDay, rateRange, sunLongitude, yearBranch } from "@/lib/fengshui/calendar";
import { codeFindings } from "@/lib/ai/code-findings";
import { filtersToQuery, floorplanSuggestions, mapSuggestions, validateFilters, validateFloorplan, validatePlan, validateScreening } from "@/lib/ai/validate";

describe("auspicious calendar (almanac maths)", () => {
  it("julian day and the sexagenary day pillar match known dates", () => {
    expect(julianDay(2000, 1, 1)).toBe(2451545);
    expect(dayPillar(2000, 1, 1).name).toBe("戊午");
    expect(dayPillar(2024, 2, 10).name).toBe("甲辰"); // วันตรุษจีน 2024
    const a = dayPillar(2026, 12, 1), b = dayPillar(2026, 12, 2);
    expect((b.idx - a.idx + 60) % 60).toBe(1); // ทุกวันเดิน +1
    expect(dayPillar(2026, 12, 1).idx).toBe((julianDay(2026, 12, 1) - 11) % 60);
  });
  it("sun longitude crosses 315° (Lichun) on ~4 Feb and 0° at the March equinox", () => {
    expect(sunLongitude(julianDay(2024, 2, 3))).toBeLessThan(315);
    expect(sunLongitude(julianDay(2024, 2, 5))).toBeGreaterThan(315);
    expect(sunLongitude(julianDay(2024, 3, 21))).toBeLessThan(2);
    expect(sunLongitude(julianDay(2024, 3, 19))).toBeGreaterThan(358);
  });
  it("month branch: 寅 after Lichun, 卯 after Jingzhe, 子 in December; boundary warning", () => {
    expect(BRANCHES[monthBranch(2024, 2, 10)]).toBe("寅");
    expect(BRANCHES[monthBranch(2024, 3, 10)]).toBe("卯");
    expect(BRANCHES[monthBranch(2024, 12, 15)]).toBe("子");
    expect(BRANCHES[monthBranch(2024, 1, 20)]).toBe("丑");
    expect(nearMonthBoundary(2024, 2, 4)).toBe(true);
    expect(nearMonthBoundary(2024, 2, 20)).toBe(false);
  });
  it("day officer: 建 when the day branch equals the month branch; 破 when it clashes with it", () => {
    expect(officerOf(2, 2)).toBe("建");
    expect(officerOf(8, 2)).toBe("破"); // 申 ชง 寅
    expect(officerOf(3, 2)).toBe("除");
    // 2024-02-08 = 壬寅 ในเดือน寅 → 建
    expect(dayPillar(2024, 2, 8).name).toBe("壬寅");
    expect(rateDay("2024-02-08", { purpose: "transfer" }).officer).toBe("建");
  });
  it("clashes and year branches", () => {
    expect(clashes(0, 6)).toBe(true);
    expect(clashes(2, 8)).toBe(true);
    expect(clashes(0, 5)).toBe(false);
    expect(BRANCHES[yearBranch(2020)]).toBe("子");
    expect(BRANCHES[yearBranch(1985)]).toBe("丑");
  });
  it("a birth-year clash lowers the score; transfer skips weekends; best days are positive and sorted", () => {
    const base = rateDay("2026-12-09", { purpose: "move_in" });
    const clash = rateDay("2026-12-09", { purpose: "move_in", birthBranches: [(dayPillar(2026, 12, 9).branch + 6) % 12] });
    expect(clash.score).toBe(base.score - 4);
    const tr = rateRange("2026-12-01", 30, { purpose: "transfer" });
    expect(tr.every((d) => d.weekday !== 0 && d.weekday !== 6)).toBe(true);
    const mv = rateRange("2026-12-01", 30, { purpose: "move_in" });
    expect(mv).toHaveLength(30);
    const best = bestDays(mv, 5);
    expect(best.every((d) => d.score > 0)).toBe(true);
    for (let i = 1; i < best.length; i++) expect(best[i - 1].score).toBeGreaterThanOrEqual(best[i].score);
    expect(rateRange("2026-12-01", 999, { purpose: "move_in" }).length).toBeLessThanOrEqual(180);
  });
});

describe("AI output validators", () => {
  it("filters keep only whitelisted values", () => {
    const f = validateFilters({ mode: "buy", province: "Nonthaburi", type: "house", min: 100, max: 5_000_000, beds: 3.7, q: "<b>x</b>", evil: "x" });
    expect(f).toMatchObject({ mode: "buy", province: "nonthaburi", type: "house", min: 100, max: 5_000_000, beds: 3 });
    expect(f.q).not.toContain("<");
    expect(validateFilters({ province: "atlantis", type: "castle", mode: "swap", max: -5, beds: 99 })).toEqual({ mode: null, province: null, type: null, min: null, max: null, beds: null, q: "" });
    expect(validateFilters(null).mode).toBeNull();
    expect(filtersToQuery(f)).toContain("province=nonthaburi");
    expect(filtersToQuery(validateFilters({}))).toBe("");
  });
  it("assistant plans are constrained", () => {
    expect(validatePlan({ tool: "search", args: { mode: "rent", province: "bangkok", max: 20000 } })).toMatchObject({ tool: "search" });
    expect(validatePlan({ tool: "details", args: { slug: "qa-abc123-xyz" } })).toEqual({ tool: "details", slug: "qa-abc123-xyz" });
    expect(validatePlan({ tool: "details", args: { slug: "../../etc/passwd" } })).toEqual({ tool: "none" });
    expect(validatePlan({ tool: "compare", args: { slugs: ["qa-abc123", "qa-def456", "bad slug", "qa-ghi789", "qa-jkl012", "qa-mno345"] } })).toMatchObject({ tool: "compare" });
    expect((validatePlan({ tool: "compare", args: { slugs: ["qa-abc123", "qa-def456", "qa-ghi789", "qa-jkl012", "qa-mno345"] } }) as { slugs: string[] }).slugs).toHaveLength(4);
    expect(validatePlan({ tool: "compare", args: { slugs: ["qa-abc123"] } })).toEqual({ tool: "none" });
    expect(validatePlan({ tool: "rm -rf" })).toEqual({ tool: "none" });
    expect(validatePlan(undefined)).toEqual({ tool: "none" });
  });
  it("screening: unknown codes dropped, notes sanitised, no evidence = no escalation", () => {
    const allowed = ["contact_info", "other"] as const;
    expect(validateScreening({ risk: "high", findings: [{ code: "contact_info", note: "<script>" }, { code: "made_up" }] }, allowed)).toEqual({ risk: "high", findings: [{ code: "contact_info", note: "script" }] });
    expect(validateScreening({ risk: "high", findings: [] }, allowed).risk).toBe("low");
    expect(validateScreening("junk", allowed)).toEqual({ risk: "low", findings: [] });
  });
  it("floor plans: grid bounds enforced; centre toilet/kitchen/spiral stairs become pending suggestions", () => {
    const fp = validateFloorplan({ readable: true, rooms: [{ kind: "toilet", row: 1, col: 1 }, { kind: "kitchen", row: 0, col: 2 }, { kind: "bedroom", row: 5, col: 0 }, { kind: "ufo", row: 0, col: 0 }, { kind: "stairs", row: 1, col: 1, spiral: true }] });
    expect(fp.rooms).toHaveLength(3);
    const s = floorplanSuggestions(fp.rooms).map((x) => x.flag);
    expect(s).toContain("INT_TOILET_CENTER");
    expect(s).toContain("INT_SPIRAL_STAIR_CENTER");
    expect(s).not.toContain("INT_KITCHEN_CENTER");
    expect(floorplanSuggestions([{ kind: "kitchen", row: 1, col: 1 }]).map((x) => x.flag)).toEqual(["INT_KITCHEN_CENTER"]);
    expect(validateFloorplan({ readable: true, rooms: [] }).readable).toBe(false);
    expect(validateFloorplan(null)).toEqual({ readable: false, rooms: [] });
  });
  it("map suggestions only when features are very close", () => {
    expect(mapSuggestions({ hospital_m: 80, park_m: null, transit_m: null }).map((x) => x.flag)).toEqual(["NB_HOSPITAL"]);
    expect(mapSuggestions({ hospital_m: 900, park_m: 2000, transit_m: 10 })).toEqual([]);
    expect(mapSuggestions({ hospital_m: null, park_m: 200, transit_m: null }).map((x) => x.flag)).toEqual(["NB_SCHOOL_PARK"]);
  });
  it("code-level screening finds contact info and scam phrasing without any AI", () => {
    expect(codeFindings("ติดต่อ 081-234-5678 ได้เลย").map((f) => f.code)).toContain("contact_info");
    expect(codeFindings("add line id: abc123 หรือ @mybroker").map((f) => f.code)).toContain("contact_info");
    expect(codeFindings("email me at a.b@c.com").map((f) => f.code)).toContain("contact_info");
    expect(codeFindings("รีบโอนเงินมัดจำก่อนด่วน").map((f) => f.code)).toContain("offplatform_payment");
    expect(codeFindings("รับประกันกำไร 20% แน่นอน").map((f) => f.code)).toContain("guaranteed_return");
    expect(codeFindings("บ้านสวย ใกล้รถไฟฟ้า 3 ห้องนอน พื้นที่ 120 ตร.ม.")).toEqual([]);
  });
});
