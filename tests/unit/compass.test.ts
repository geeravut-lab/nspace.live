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
