import { describe, expect, it } from "vitest";
import { angleDiff, circMean, facingVerdict } from "@/lib/fengshui/compass";

describe("compass maths", () => {
  it("angleDiff wraps around north", () => {
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(10, 350)).toBe(20);
    expect(angleDiff(0, 180)).toBe(180);
    expect(angleDiff(90, 90)).toBe(0);
    expect(angleDiff(725, 5)).toBe(0);
  });
  it("circMean averages across north without the 0/360 trap", () => {
    expect(Math.round(circMean([350, 10])!) % 360).toBe(0);
    expect(Math.round(circMean([90, 90, 90])!)).toBe(90);
    expect(circMean([])).toBeNull();
  });
  it("facingVerdict: ≤15 match, ≤45 close, else off", () => {
    expect(facingVerdict(185, 180)).toEqual({ verdict: "match", diff: 5 });
    expect(facingVerdict(195, 180).verdict).toBe("match");
    expect(facingVerdict(200, 180).verdict).toBe("close");
    expect(facingVerdict(225, 180).verdict).toBe("close");
    expect(facingVerdict(270, 180)).toEqual({ verdict: "off", diff: 90 });
    expect(facingVerdict(5, 355)).toEqual({ verdict: "match", diff: 10 });
  });
});

import { mountainTag, mountainCenter } from "@/lib/fengshui/luopan";
describe("luopan tags", () => {
  it("246° is SW3 · 申 (same as popular luopan apps) and 180° is S2 · 午", () => {
    const a = mountainTag(246);
    expect(a.code).toBe("SW3"); expect(a.name).toBe("申");
    const b = mountainTag(180);
    expect(b.code).toBe("S2"); expect(b.name).toBe("午");
    expect(mountainTag(0).code).toBe("N2"); // 子
    expect(mountainTag(350).code).toBe("N1"); // 壬 (337.5–352.5)
  });
  it("each mountain centre maps back to its own tag", () => {
    for (let i = 0; i < 24; i++) expect(mountainTag(mountainCenter(i)).idx).toBe(i);
  });
});
