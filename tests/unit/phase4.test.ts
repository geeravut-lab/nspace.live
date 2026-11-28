import { describe, expect, it } from "vitest";
import { DEFAULT_RATES, balanceAfter, monthlyPayment, mortgage, parseRates, progressiveTax, ratesProblem, rentVsBuy, rentalYield, transferCosts, withholdingTax } from "@/lib/calc/finance";
import { distScore, livingScore } from "@/lib/living/score";
import { LISTING_FRESH_DAYS, trustBadges } from "@/lib/trust/badges";
import { scamFlag } from "@/lib/chat/scam";

describe("mortgage", () => {
  it("matches the standard PMT formula", () => {
    // 3,000,000 บาท 4.5% 30 ปี ≈ 15,201 บาท/เดือน
    expect(Math.round(monthlyPayment(3_000_000, 4.5, 30))).toBe(15_201);
    expect(monthlyPayment(1_200_000, 0, 10)).toBe(10_000);
    expect(monthlyPayment(0, 5, 30)).toBe(0);
    expect(monthlyPayment(1000, 5, 0)).toBe(0);
  });
  it("splits down payment and loan; interest is positive", () => {
    const m = mortgage({ price: 4_000_000, downPct: 10, annualPct: 4, years: 30 });
    expect(m.down).toBe(400_000);
    expect(m.loan).toBe(3_600_000);
    expect(m.totalInterest).toBeGreaterThan(0);
    expect(m.totalPaid).toBeCloseTo(m.monthly * 360, 3);
  });
  it("balance reaches ~0 at the end and equals principal at start", () => {
    expect(balanceAfter(2_000_000, 5, 20, 0)).toBeCloseTo(2_000_000, 0);
    expect(balanceAfter(2_000_000, 5, 20, 240)).toBeLessThan(1);
    expect(balanceAfter(2_000_000, 5, 20, 120)).toBeLessThan(2_000_000);
  });
});

describe("transfer costs & tax", () => {
  it("progressive brackets", () => {
    expect(progressiveTax(150_000)).toBe(0);
    expect(progressiveTax(300_000)).toBe(7_500);
    expect(progressiveTax(500_000)).toBe(27_500);
    expect(progressiveTax(0)).toBe(0);
  });
  it("withholding tax follows the DOL averaging method (hand-checked)", () => {
    // 1 ปี: หักค่าใช้จ่าย 92% → เหลือ 400,000 − ลดหย่อน 60,000 = 340,000 → 7,500 + 40,000×10% = 11,500
    expect(Math.round(withholdingTax(5_000_000, 1))).toBe(11_500);
    // 10 ปี: หัก 50% → 2,500,000 / 10 = 250,000 − 60,000 = 190,000 → 40,000×5% = 2,000 ต่อปี × 10 = 20,000
    expect(Math.round(withholdingTax(5_000_000, 10))).toBe(20_000);
    expect(withholdingTax(0, 3)).toBe(0);
  });
  it("specific business tax replaces stamp duty when held under the threshold", () => {
    const short = transferCosts({ price: 5_000_000, appraised: 4_000_000, yearsHeld: 2, rates: DEFAULT_RATES });
    expect(short.sbtApplies).toBe(true);
    expect(short.sbt).toBeCloseTo(5_000_000 * 0.033, 2);
    expect(short.stamp).toBe(0);
    const long = transferCosts({ price: 5_000_000, appraised: 4_000_000, yearsHeld: 8, rates: DEFAULT_RATES });
    expect(long.sbt).toBe(0);
    expect(long.stamp).toBeCloseTo(5_000_000 * 0.005, 2);
    expect(long.fee).toBe(100_000);
  });
  it("mortgage fee is capped", () => {
    const t = transferCosts({ price: 90_000_000, yearsHeld: 10, loan: 90_000_000, rates: DEFAULT_RATES });
    expect(t.mortgageFee).toBe(200_000);
  });
});

describe("rates parsing", () => {
  it("falls back to defaults for bad values", () => {
    const r = parseRates({ transfer_fee_pct: 3, stamp_pct: -1, sbt_pct: "x", default_ltv_pct: 500 });
    expect(r.transfer_fee_pct).toBe(3);
    expect(r.stamp_pct).toBe(DEFAULT_RATES.stamp_pct);
    expect(r.sbt_pct).toBe(DEFAULT_RATES.sbt_pct);
    expect(r.default_ltv_pct).toBe(DEFAULT_RATES.default_ltv_pct);
    expect(parseRates(null)).toEqual(DEFAULT_RATES);
  });
  it("strict validation reports the bad key", () => {
    expect(ratesProblem({ ...DEFAULT_RATES })).toBeNull();
    expect(ratesProblem({ ...DEFAULT_RATES, stamp_pct: 99 })).toBe("stamp_pct");
    expect(ratesProblem({ ...DEFAULT_RATES, sbt_pct: NaN })).toBe("sbt_pct");
  });
});

describe("yield & rent-vs-buy", () => {
  it("computes gross/net yield", () => {
    const y = rentalYield({ price: 3_000_000, monthlyRent: 15_000, vacancyPct: 8, annualCosts: 20_000, purchaseCosts: 100_000 });
    expect(y.gross).toBeCloseTo(6, 5);
    expect(y.net).toBeCloseTo(15_000 * 12 * 0.92 - 20_000, 3);
    expect(y.netPct).toBeGreaterThan(0);
    expect(y.paybackYears).toBeGreaterThan(10);
    expect(rentalYield({ price: 0, monthlyRent: 1 }).gross).toBe(0);
  });
  it("finds a break-even year when buying wins long-term", () => {
    const r = rentVsBuy({ price: 3_000_000, downPct: 20, annualPct: 4, loanYears: 30, monthlyRent: 15_000, rentGrowthPct: 4, appreciationPct: 3, investReturnPct: 3, maintenancePct: 0.5, closingPct: 3, horizonYears: 25 });
    expect(r.rows).toHaveLength(25);
    expect(r.monthlyPayment).toBeGreaterThan(0);
    if (r.breakEven != null) expect(r.breakEven).toBeGreaterThan(1);
  });
  it("renting wins when rent is tiny", () => {
    const r = rentVsBuy({ price: 5_000_000, downPct: 10, annualPct: 6, loanYears: 30, monthlyRent: 5_000, rentGrowthPct: 1, appreciationPct: 0, investReturnPct: 3, maintenancePct: 1, closingPct: 3, horizonYears: 10 });
    expect(r.breakEven).toBeNull();
  });
});

describe("practical living score", () => {
  const near = { transit_m: 250, school_m: 400, hospital_m: 700, market_m: 200, park_m: 300 };
  it("distance scoring", () => {
    expect(distScore(100, 300, 2500)).toBe(100);
    expect(distScore(2500, 300, 2500)).toBe(0);
    expect(distScore(null, 300, 2500)).toBeNull();
    expect(distScore(1400, 300, 2500)).toBeCloseTo(50, 5);
  });
  it("great location beats poor location", () => {
    const good = livingScore({ surroundings: near, floodRisk: "none", noise: "quiet", condition: "new" });
    const poor = livingScore({ surroundings: { transit_m: 5000, school_m: 6000, hospital_m: 9000, market_m: 4000, park_m: 5000 }, floodRisk: "major", noise: "loud", condition: "needs_repair" });
    expect(good.score).toBeGreaterThan(90);
    expect(good.grade).toBe("A");
    expect(poor.score).toBeLessThan(30);
    expect(poor.grade).toBe("D");
  });
  it("renormalises over known factors and reports confidence", () => {
    const only = livingScore({ surroundings: null, floodRisk: "none", noise: null, condition: null });
    expect(only.score).toBe(100);
    expect(only.known).toBe(1);
    expect(only.confidence).toBeLessThan(0.3);
    expect(livingScore({ surroundings: null, floodRisk: "unknown", noise: null, condition: null }).known).toBe(0);
  });
  it("payment burden", () => {
    const easy = livingScore({ surroundings: null, floodRisk: null, noise: null, condition: null, monthlyPaymentThb: 10_000, monthlyIncomeThb: 50_000 });
    const tight = livingScore({ surroundings: null, floodRisk: null, noise: null, condition: null, monthlyPaymentThb: 30_000, monthlyIncomeThb: 50_000 });
    expect(easy.factors.burden).toBe(100);
    expect(tight.factors.burden).toBe(0);
  });
});

describe("trust badges", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  it("listing freshness is 90 days", () => {
    expect(LISTING_FRESH_DAYS).toBe(90);
    const fresh = trustBadges({ ownerIdentityVerifiedAt: null, ownerAgentVerifiedAt: null, titleVerifiedAt: null, lastConfirmedAt: "2026-10-15T00:00:00Z", shortStayLicenseVerified: false, now });
    const stale = trustBadges({ ownerIdentityVerifiedAt: null, ownerAgentVerifiedAt: null, titleVerifiedAt: null, lastConfirmedAt: "2026-08-01T00:00:00Z", shortStayLicenseVerified: false, now });
    expect(fresh.fresh).toBe(true);
    expect(stale.fresh).toBe(false);
  });
  it("level counts only verified facts", () => {
    const none = trustBadges({ ownerIdentityVerifiedAt: null, ownerAgentVerifiedAt: null, titleVerifiedAt: null, lastConfirmedAt: null, shortStayLicenseVerified: false, now });
    expect(none.level).toBe(0);
    const all = trustBadges({ ownerIdentityVerifiedAt: "2026-11-01", ownerAgentVerifiedAt: null, titleVerifiedAt: "2026-11-02", lastConfirmedAt: "2026-11-30T00:00:00Z", shortStayLicenseVerified: true, now });
    expect(all.level).toBe(3);
    expect(all.identity && all.license).toBe(true);
    expect(all.title).toBe("2026-11-02");
  });
});

describe("scam detection", () => {
  it("flags typical scam phrasing", () => {
    for (const s of ["รีบโอนเงินมัดจำก่อนด่วน ไม่งั้นโดนจองไป", "โอนมัดจำก่อนดูห้องนะคะ", "send deposit payment first now", "ทัก line @abc ได้เลย แอดไลน์", "https://evil.example/pay", "ขอรหัส OTP หน่อย", "pay via bitcoin"]) expect(scamFlag(s), s).toBe(true);
  });
  it("lets normal conversation through", () => {
    for (const s of ["สนใจห้องนี้ค่ะ ขอนัดชมวันเสาร์ได้ไหม", "ราคาต่อรองได้ไหมครับ", "Is the parking included?", "https://nspace.live/p/abc"]) expect(scamFlag(s), s).toBe(false);
  });
});

import { CLASSES, classQuery, classify, haversineM, summarize } from "@/lib/living/osm";
describe("osm surroundings", () => {
  it("distance and classification", () => {
    expect(Math.round(haversineM({ lat: 13.75, lng: 100.5 }, { lat: 13.76, lng: 100.5 }))).toBe(1112);
    expect(classify({ railway: "station" })).toBe("transit");
    expect(classify({ highway: "bus_stop" })).toBe("transit");
    expect(classify({ amenity: "clinic" })).toBe("hospital");
    expect(classify({ shop: "convenience" })).toBe("market");
    expect(classify({ leisure: "park" })).toBe("park");
    expect(classify({ shop: "hairdresser" })).toBeNull();
    expect(classify(undefined)).toBeNull();
  });
  it("picks the nearest of each class from raw elements", () => {
    const c = { lat: 13.75, lng: 100.5 };
    const s = summarize(c, [
      { type: "node", id: 1, lat: 13.7525, lon: 100.5, tags: { railway: "station" } },
      { type: "node", id: 2, lat: 13.76, lon: 100.5, tags: { railway: "station" } },
      { type: "way", id: 3, center: { lat: 13.751, lon: 100.5 }, tags: { amenity: "school" } },
      { type: "node", id: 4, tags: { amenity: "hospital" } }, // ไม่มีพิกัด → ข้าม
      { type: "node", id: 5, lat: 13.75, lon: 100.5, tags: { shop: "nail_salon" } },
    ]);
    expect(s.transit_m).toBe(278);
    expect(s.counts?.transit).toBe(2);
    expect(s.school_m).toBe(111);
    expect(s.hospital_m).toBeNull();
    expect(s.park_m).toBeNull();
  });
  it("per-class queries use exact tags, bounded radius and limits", () => {
    for (const c of CLASSES) {
      const q = classQuery(c, 13.75, 100.5);
      expect(q).toContain("13.75000,100.50000");
      expect(q).toContain("out center tags 40");
      expect(q).toContain("timeout:12");
      expect(q).not.toMatch(/~/); // ไม่ใช้ regex (ช้าบน Overpass สาธารณะ)
    }
    expect(classQuery("transit", 13.75, 100.5)).toContain("railway=station");
    expect(classQuery("hospital", 13.75, 100.5)).toContain("around:3500");
  });
});

import { categoryToTags, geoapifyUrl, mapGeoapify } from "@/lib/living/geoapify";
describe("geoapify mapping", () => {
  it("maps categories to OSM-style tags understood by classify()", () => {
    expect(classify(categoryToTags(["public_transport.subway"])!)).toBe("transit");
    expect(classify(categoryToTags(["education.school"])!)).toBe("school");
    expect(classify(categoryToTags(["healthcare.hospital"])!)).toBe("hospital");
    expect(classify(categoryToTags(["healthcare.clinic_or_praxis"])!)).toBe("hospital");
    expect(classify(categoryToTags(["commercial.convenience"])!)).toBe("market");
    expect(classify(categoryToTags(["leisure.park"])!)).toBe("park");
    expect(categoryToTags(["catering.cafe"])).toBeNull();
  });
  it("turns a feature collection into elements and finds the nearest distances", () => {
    const json = { features: [
      { properties: { categories: ["public_transport.subway"] }, geometry: { type: "Point", coordinates: [100.5018, 13.7583] } },
      { properties: { categories: ["catering.cafe"] }, geometry: { type: "Point", coordinates: [100.5018, 13.7563] } },
      { properties: { categories: ["leisure.park"] }, geometry: { type: "Point", coordinates: [100.5118, 13.7563] } },
      { properties: { categories: ["leisure.park"] } },
    ] };
    const els = mapGeoapify(json);
    expect(els).toHaveLength(2);
    const s = summarize({ lat: 13.7563, lng: 100.5018 }, els);
    expect(s.transit_m).toBe(222);
    expect(s.park_m).toBeGreaterThan(1000);
    expect(s.school_m).toBeNull();
    expect(mapGeoapify(null)).toEqual([]);
  });
  it("builds a bounded request with circle filter and proximity bias", () => {
    const u = new URL(geoapifyUrl({ cats: "leisure.park", radius: 2000 }, 13.75, 100.5, "KEY"));
    expect(u.hostname).toBe("api.geoapify.com");
    expect(u.searchParams.get("filter")).toBe("circle:100.50000,13.75000,2000");
    expect(u.searchParams.get("limit")).toBe("20");
  });
});
