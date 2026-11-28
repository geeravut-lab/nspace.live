import { describe, expect, it } from "vitest";
import {
  analyze, annualChart, centerStarOfYear, computeKua, digitRoot, flyingStarChart, fly, mansionOf, mansionTable, mountainIndex, numerologyScore,
  periodOf, sectorOf, solarYear, FLAGS, FLAG_BY_ID, MOUNTAIN_NAMES, gradeOf,
} from "@/lib/fengshui";

describe("kua", () => {
  it("matches knowledge examples", () => {
    expect(computeKua("1985-06-01", "male").kua).toBe(6);
    expect(computeKua("1985-06-01", "female").kua).toBe(9);
    expect(computeKua("1990-06-01", "male").kua).toBe(1);
    const f90 = computeKua("1990-06-01", "female");
    expect(f90.rawKua).toBe(5);
    expect(f90.kua).toBe(8);
    expect(computeKua("2003-06-01", "male").kua).toBe(6);
    expect(computeKua("2001-06-01", "female").kua).toBe(7);
    const m86 = computeKua("1986-06-01", "male");
    expect(m86.rawKua).toBe(5);
    expect(m86.kua).toBe(2);
  });
  it("uses Lichun year", () => {
    expect(solarYear("1990-01-20").year).toBe(1989);
    expect(solarYear("1990-02-10").year).toBe(1990);
    expect(solarYear("1990-02-04").lichunBoundary).toBe(true);
  });
  it("mansion tables", () => {
    expect(mansionOf(1, "SE")).toBe("sheng_qi");
    expect(mansionOf(1, "SW")).toBe("jue_ming");
    expect(mansionOf(9, "E")).toBe("sheng_qi");
    expect(Object.values(mansionTable(6)).sort()).toHaveLength(8);
    for (const k of [1, 2, 3, 4, 6, 7, 8, 9]) expect(new Set(Object.values(mansionTable(k))).size).toBe(8);
  });
});

describe("period & sectors", () => {
  it("period table", () => {
    expect(periodOf(1964)).toBe(6);
    expect(periodOf(1984)).toBe(7);
    expect(periodOf(2004)).toBe(8);
    expect(periodOf(2023)).toBe(8);
    expect(periodOf(2024)).toBe(9);
    expect(periodOf(2044)).toBe(1);
  });
  it("sectors and mountains", () => {
    expect(sectorOf(0)).toBe("N");
    expect(sectorOf(22.4)).toBe("N");
    expect(sectorOf(22.5)).toBe("NE");
    expect(sectorOf(359)).toBe("N");
    expect(MOUNTAIN_NAMES[mountainIndex(180)]).toBe("午");
    expect(MOUNTAIN_NAMES[mountainIndex(0)]).toBe("子");
    expect(MOUNTAIN_NAMES[mountainIndex(340)]).toBe("壬");
  });
});

describe("flying star", () => {
  it("period 9 sit 午 face 子 fixture", () => {
    const c = flyingStarChart(9, 180);
    const exp = {
      SE: [8, 3, 6], S: [4, 8, 1], SW: [6, 1, 8], E: [7, 2, 7], C: [9, 4, 5], W: [2, 6, 3], NE: [3, 7, 2], N: [5, 9, 9], NW: [1, 5, 4],
    } as const;
    for (const [p, [b, m, w]] of Object.entries(exp)) {
      expect([c.base[p as keyof typeof c.base], c.mountain[p as keyof typeof c.base], c.water[p as keyof typeof c.base]], p).toEqual([b, m, w]);
    }
    expect(c.kind).toBe("double_facing");
  });
  it("period 8 sit 子 face 午 fixture", () => {
    const c = flyingStarChart(8, 0);
    expect([c.base.S, c.mountain.S, c.water.S]).toEqual([3, 8, 8]);
    expect([c.base.N, c.mountain.N, c.water.N]).toEqual([4, 9, 7]);
    expect([c.base.C, c.mountain.C, c.water.C]).toEqual([8, 4, 3]);
    expect(c.kind).toBe("double_facing");
  });
  it("period 8: wang-shan-wang-xiang and reversed sets match textbook", () => {
    const names = (kind: string) => {
      const out: string[] = [];
      for (let i = 0; i < 24; i++) {
        const deg = (i * 15 + 337.5 + 7.5) % 360; // กึ่งกลางภูเขา
        if (flyingStarChart(8, deg).kind === kind) out.push(MOUNTAIN_NAMES[mountainIndex(deg)]);
      }
      return out.sort();
    };
    expect(names("wang_shan_wang_xiang")).toEqual(["丑", "亥", "乾", "巳", "未", "巽"].sort());
    expect(names("reversed")).toEqual(["艮", "寅", "辰", "坤", "申", "戌"].sort());
  });
  it("period 9 has no wang-shan-wang-xiang nor reversed", () => {
    for (let i = 0; i < 24; i++) {
      const deg = (i * 15 + 345) % 360;
      expect(["double_facing", "double_sitting"]).toContain(flyingStarChart(9, deg).kind);
    }
  });
  it("fly wraps", () => {
    const f = fly(9, 1);
    expect(f.C).toBe(9);
    expect(f.NW).toBe(1);
    expect(fly(1, -1).NW).toBe(9);
  });
});

describe("annual stars", () => {
  it("2025–2027", () => {
    expect([centerStarOfYear(2025), centerStarOfYear(2026), centerStarOfYear(2027)]).toEqual([2, 1, 9]);
    const a = annualChart(2026);
    expect([a.NW, a.W, a.NE, a.S, a.N, a.SW, a.E, a.SE]).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(annualChart(2025).NE).toBe(5);
    expect(annualChart(2027).N).toBe(5);
  });
});

describe("numerology", () => {
  it("root & patterns", () => {
    expect(digitRoot("583/56")).toEqual({ sum: 27, root: 9 });
    expect(digitRoot("12A").root).toBe(3);
    expect(numerologyScore("168", null)!.value).toBeGreaterThan(numerologyScore("14", null)!.value);
    expect(numerologyScore("999", 4)!.value).toBeLessThanOrEqual(5);
    expect(numerologyScore(null, null)).toBeNull();
  });
});

describe("analyze", () => {
  const base = { propertyType: "detached_house" as const, facingDeg: 180, buildYear: 2024, evaluationDate: "2026-11-28" };
  it("returns bounded score, aspects, disclaimer", () => {
    const r = analyze({ ...base, unitNumber: "88/8", flags: ["BACK_SUPPORT", "FRONT_OPEN_MINGTANG", "LAND_SQUARE_RECT", "DOOR_BRIGHT_SPACIOUS", "INT_GOOD_LIGHT_AIR"], landShape: "square", owner: { birthDate: "1985-06-01", gender: "male" } });
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.schema).toBe("feng-shui-result.v1");
    expect(r.disclaimer.th).toContain("ความเชื่อ");
    expect(r.aspects.direction).not.toBeNull();
    expect(r.aspects.element).not.toBeNull();
    expect(r.owner?.kua).toBe(6);
  });
  it("good beats bad", () => {
    const good = analyze({ ...base, flags: ["BACK_SUPPORT", "FRONT_OPEN_MINGTANG", "ROAD_CURVE_HUGGING", "LAND_SQUARE_RECT", "DOOR_BRIGHT_SPACIOUS"], landShape: "square" });
    const bad = analyze({ ...base, flags: ["ROAD_T_JUNCTION", "NB_POWER_POLE_DOOR", "INT_TOILET_CENTER", "BACK_EMPTY", "LAND_TRIANGLE"], landShape: "triangle" });
    expect(good.score).toBeGreaterThan(bad.score);
    expect(bad.warnings.length).toBeGreaterThan(0);
  });
  it("caps at 79 with a major negative unless remedied", () => {
    const flags = ["BACK_SUPPORT", "FRONT_OPEN_MINGTANG", "ROAD_CURVE_HUGGING", "LAND_SQUARE_RECT", "DOOR_BRIGHT_SPACIOUS", "WATER_FRONT_HUGGING", "INT_GOOD_LIGHT_AIR", "ROAD_T_JUNCTION"];
    const r = analyze({ ...base, flags, landShape: "square", unitNumber: "168" });
    expect(r.score).toBeLessThanOrEqual(79);
    const r2 = analyze({ ...base, flags, flagsRemedied: ["ROAD_T_JUNCTION"], landShape: "square", unitNumber: "168" });
    expect(r2.score).toBeGreaterThanOrEqual(r.score);
  });
  it("missing data lowers confidence, still works", () => {
    const r = analyze({ propertyType: "condo", facingDeg: null, evaluationDate: "2026-11-28" });
    expect(r.confidence).toBeLessThan(0.7);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.aspects.direction).toBeNull();
  });
  it("ignores unknown flags and owner without gender", () => {
    const r = analyze({ ...base, flags: ["NOPE"], owner: { birthDate: "1990-01-01", gender: null } });
    expect(r.owner).toBeUndefined();
  });
  it("grades", () => {
    expect([gradeOf(95), gradeOf(85), gradeOf(75), gradeOf(65), gradeOf(55), gradeOf(10)]).toEqual(["A+", "A", "B", "C", "D", "F"]);
  });
  it("flag ids are unique", () => {
    expect(FLAG_BY_ID.size).toBe(FLAGS.length);
  });
});
