import { describe, expect, it } from "vitest";
import { estimate, trim, MIN_COMPS, type Comp } from "@/lib/avm";
import { hoursLeft, incidentUrgency, levelOf, overall, type Raw } from "@/lib/ops/health";

const comp = (id: string, price: number, sqm: number, district = "A"): Comp => ({ id, district, areaSqm: sqm, areaSqw: null, priceThb: price });
const target = { id: "t", type: "condo", district: "A", areaSqm: 50, areaSqw: null, priceThb: 5_000_000 as number | null };

describe("AVM", () => {
  it("needs at least 3 comparables with usable areas and prices", () => {
    expect(MIN_COMPS).toBe(3);
    expect(estimate(target, [comp("1", 4e6, 40), comp("2", 5e6, 50)])).toBeNull();
    expect(estimate({ ...target, areaSqm: null }, [comp("1", 4e6, 40), comp("2", 5e6, 50), comp("3", 6e6, 60)])).toBeNull();
    expect(estimate(target, [comp("1", 4e6, 0), comp("2", 0, 50), comp("3", 6e6, 60)])).toBeNull();
  });
  it("estimates from the median price per sqm and never uses the listing itself", () => {
    const comps = [comp("a", 4_000_000, 40), comp("b", 5_000_000, 50), comp("c", 6_000_000, 60), comp("t", 99_000_000, 50)];
    const r = estimate(target, comps)!;
    expect(r.n).toBe(3); expect(r.ppu).toBe(100_000); expect(r.mid).toBe(5_000_000);
    expect(r.confidence).toBe("low"); expect(r.position).toBe("within"); expect(r.pctVsMid).toBe(0);
  });
  it("prefers the same district when it has enough comparables, else falls back to the province", () => {
    const d = [comp("a", 4e6, 40, "A"), comp("b", 5e6, 50, "A"), comp("c", 6e6, 60, "A"), comp("x", 20e6, 50, "B"), comp("y", 21e6, 50, "B")];
    expect(estimate(target, d)!.scope).toBe("district");
    expect(estimate({ ...target, district: "Z" }, d)!.scope).toBe("province");
  });
  it("trims outliers and reports position against the range", () => {
    const base = Array.from({ length: 8 }, (_, i) => comp(String(i), (95_000 + i * 1000) * 50, 50));
    const withOutlier = [...base, comp("o", 900_000 * 50, 50)];
    expect(trim(withOutlier.map((c) => c.priceThb / (c.areaSqm as number))).length).toBe(8);
    const r = estimate({ ...target, priceThb: 9_000_000 }, withOutlier)!;
    expect(r.confidence).toBe("medium"); expect(r.position).toBe("above"); expect(r.pctVsMid).toBeGreaterThan(50);
    expect(estimate({ ...target, priceThb: 3_000_000 }, withOutlier)!.position).toBe("below");
  });
  it("uses square wa for land", () => {
    const land = (id: string, p: number, wa: number): Comp => ({ id, district: null, areaSqm: null, areaSqw: wa, priceThb: p });
    const r = estimate({ id: "t", type: "land", district: null, areaSqm: null, areaSqw: 100, priceThb: null }, [land("a", 5e6, 100), land("b", 6e6, 100), land("c", 7e6, 100)])!;
    expect(r.unit).toBe("sqw"); expect(r.mid).toBe(6_000_000); expect(r.position).toBeNull();
  });
});

describe("health levels", () => {
  const ok: Raw = { cronAgeMin: 5, queueQueued: 3, lineHalted: false, slipsWaiting: 0, aiErrors24h: 0, incidentsOverdue: 0, incidentsDueSoon: 0, verifPending: 4, reportsOpen: 2, dbMs: 120 };
  const lv = (r: Partial<Raw>) => overall(levelOf({ ...ok, ...r }));
  it("is ok when nothing is wrong (pending work alone is not an alarm)", () => expect(lv({})).toBe("ok"));
  it("flags a stale or missing cron tick", () => { expect(lv({ cronAgeMin: 45 })).toBe("warn"); expect(lv({ cronAgeMin: 400 })).toBe("crit"); expect(lv({ cronAgeMin: null })).toBe("crit"); });
  it("flags queue backlog, halted LINE, old slips, AI errors, slow DB", () => {
    expect(lv({ queueQueued: 250 })).toBe("warn"); expect(lv({ queueQueued: 700 })).toBe("crit");
    expect(lv({ lineHalted: true })).toBe("warn"); expect(lv({ slipsWaiting: 1 })).toBe("warn");
    expect(lv({ aiErrors24h: 30 })).toBe("warn"); expect(lv({ aiErrors24h: 150 })).toBe("crit");
    expect(lv({ dbMs: 1500 })).toBe("warn"); expect(lv({ dbMs: 5000 })).toBe("crit");
  });
  it("an overdue breach notice is always critical", () => { expect(lv({ incidentsOverdue: 1 })).toBe("crit"); expect(lv({ incidentsDueSoon: 1 })).toBe("warn"); });
  it("honours custom thresholds", () => expect(overall(levelOf({ ...ok, queueQueued: 60 }, { queueMax: 50, slipHours: 24 }))).toBe("warn"));
});

describe("72-hour breach clock", () => {
  const t0 = Date.UTC(2026, 11, 1, 3, 0, 0);
  const iso = new Date(t0).toISOString();
  it("counts down from detection", () => {
    expect(hoursLeft(iso, t0)).toBe(72);
    expect(hoursLeft(iso, t0 + 60 * 3600_000)).toBe(12);
    expect(hoursLeft(iso, t0 + 80 * 3600_000)).toBe(-8);
  });
  it("classifies urgency", () => {
    const i = { detected_at: iso, pdpc_notified_at: null as string | null, status: "open" };
    expect(incidentUrgency(i, t0 + 10 * 3600_000)).toBe("ok");
    expect(incidentUrgency(i, t0 + 61 * 3600_000)).toBe("soon");
    expect(incidentUrgency(i, t0 + 73 * 3600_000)).toBe("overdue");
    expect(incidentUrgency({ ...i, pdpc_notified_at: iso }, t0 + 99 * 3600_000)).toBe("done");
    expect(incidentUrgency({ ...i, status: "closed" }, t0 + 99 * 3600_000)).toBe("done");
  });
});
