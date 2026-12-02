import { describe, expect, it } from "vitest";
import { affordability, balanceAfter, DEFAULT_RATES, monthlyPayment, splitAt, upfrontCosts, yearlySchedule } from "@/lib/calc/finance";

describe("mortgage tool — split, schedule, upfront, affordability", () => {
  const P = 4_500_000;
  it("first-month split matches the reference example (3% / 30y → 41% principal / 59% interest)", () => {
    const s = splitAt(P, 3, 30, 1);
    expect(Math.round(s.payment)).toBe(18972);
    expect(Math.round(s.interest)).toBe(11250);
    expect(Math.round(s.principal)).toBe(7722);
    expect(Math.round(s.principalPct)).toBe(41);
    expect(Math.round(s.interestPct)).toBe(59);
    expect(s.interest + s.principal).toBeCloseTo(s.payment, 6);
  });
  it("interest share falls and principal share rises over time; last month is almost all principal", () => {
    const a = splitAt(P, 3, 30, 1), b = splitAt(P, 3, 30, 180), c = splitAt(P, 3, 30, 360);
    expect(b.interest).toBeLessThan(a.interest);
    expect(Math.round(b.principal)).toBe(12074);
    expect(c.interestPct).toBeLessThan(1);
    expect(c.balance).toBeCloseTo(0, 0);
    expect(splitAt(P, 3, 30, 9999).month).toBe(360); // เกินช่วง → งวดสุดท้าย
    expect(splitAt(P, 3, 30, -5).month).toBe(1);
  });
  it("zero interest and degenerate inputs never produce NaN", () => {
    const z = splitAt(1_200_000, 0, 10, 5);
    expect(z.interest).toBe(0); expect(z.principal).toBeCloseTo(10000, 6);
    for (const x of [splitAt(0, 3, 30, 1), splitAt(P, 3, 0, 1), splitAt(NaN, 3, 30, 1)]) { expect(Number.isFinite(x.payment)).toBe(true); expect(Number.isFinite(x.principalPct)).toBe(true); }
    expect(yearlySchedule(0, 3, 30)).toEqual([]);
    expect(yearlySchedule(P, 3, 0)).toEqual([]);
  });
  it("yearly schedule starts at the loan, ends at zero and the sums reconcile", () => {
    const rows = yearlySchedule(P, 3, 30);
    expect(rows).toHaveLength(31);
    expect(rows[0].balance).toBe(P);
    expect(rows[30].balance).toBe(0);
    expect(Math.round(rows[5].balance)).toBe(Math.round(balanceAfter(P, 3, 30, 60)));
    const last = rows[30];
    expect(Math.round(last.cumPrincipal)).toBe(P);
    expect(Math.round(last.cumInterest)).toBe(Math.round(monthlyPayment(P, 3, 30) * 360 - P));
    for (let i = 1; i < rows.length; i++) { expect(rows[i].balance).toBeLessThanOrEqual(rows[i - 1].balance); expect(rows[i].cumInterest).toBeGreaterThanOrEqual(rows[i - 1].cumInterest); }
  });
  it("upfront costs: down + mortgage fee (capped) + buyer's share of the transfer fee", () => {
    const u = upfrontCosts({ price: 5_000_000, loan: P, rates: DEFAULT_RATES });
    expect(u.down).toBe(500_000);
    expect(u.mortgageFee).toBe(45_000);
    expect(u.transferFee).toBe(100_000);
    expect(u.buyerTransfer).toBe(50_000);
    expect(u.total).toBe(595_000);
    expect(upfrontCosts({ price: 50_000_000, loan: 45_000_000, rates: DEFAULT_RATES }).mortgageFee).toBe(DEFAULT_RATES.mortgage_fee_cap);
    expect(upfrontCosts({ price: 5_000_000, loan: 0, rates: DEFAULT_RATES }).mortgageFee).toBe(0);
    expect(upfrontCosts({ price: 5_000_000, loan: 6_000_000, rates: DEFAULT_RATES }).down).toBe(0); // กู้เกินราคา → ไม่ติดลบ
    expect(upfrontCosts({ price: 5_000_000, loan: P, rates: DEFAULT_RATES, transferBuyerShare: 9 }).buyerTransfer).toBe(100_000);
  });
  it("affordability zones at the 30% and 40% edges; no income → no verdict", () => {
    expect(affordability(18972, 0)).toBeNull();
    expect(affordability(NaN, 50000)).toBeNull();
    expect(affordability(30000, 100000)?.zone).toBe("good");
    expect(affordability(30001, 100000)?.zone).toBe("caution");
    expect(affordability(40000, 100000)?.zone).toBe("caution");
    expect(affordability(40001, 100000)?.zone).toBe("high");
    expect(Math.round(affordability(18972, 55000)!.pct)).toBe(34);
    expect(Math.round(affordability(18972, 55000)!.incomeNeeded40)).toBe(47430);
  });
});
