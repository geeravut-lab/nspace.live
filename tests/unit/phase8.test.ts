import { describe, expect, it } from "vitest";
import { crc16, normalizeTarget, promptpayPayload } from "@/lib/pay/promptpay";
import { canUploadSlip, dueDateFor, invoicePeriods, nextBoostEnd, planEnd, platformFee } from "@/lib/pay/rules";
import { termsHash, validSignerName, validateTerms } from "@/lib/contracts";
import { checkOffer, DEFAULT_LEGAL, type OfferInput } from "@/lib/listings/legal";
import { EXTRAS, extrasFromDetails, extrasToDetails } from "@/lib/listings/offer-extras";
import { OFFER_TYPES, MODE_OFFERS } from "@/lib/listings/constants";

describe("promptpay", () => {
  it("crc16 matches the CCITT-FALSE check value", () => expect(crc16("123456789")).toBe("29B1"));
  it("normalises phone and tax id, rejects others", () => {
    expect(normalizeTarget("081-234 5678")).toEqual({ kind: "phone", value: "0066812345678" });
    expect(normalizeTarget("0105536000001")).toEqual({ kind: "taxid", value: "0105536000001" });
    expect(normalizeTarget("12345")).toBeNull();
    expect(normalizeTarget("1234567890")).toBeNull();
  });
  it("builds a dynamic QR payload with amount and a valid checksum", () => {
    const p = promptpayPayload("0812345678", 1250.5)!;
    expect(p.startsWith("000201010212")).toBe(true);
    expect(p).toContain("A000000677010111");
    expect(p).toContain("54071250.50");
    expect(p.slice(-8, -4)).toBe("6304");
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)));
  });
  it("uses a static QR when no amount, and refuses bad targets", () => {
    expect(promptpayPayload("0812345678")!.startsWith("000201010211")).toBe(true);
    expect(promptpayPayload("nope", 10)).toBeNull();
  });
});

describe("payment rules", () => {
  it("extends a running boost instead of overlapping", () => {
    const now = Date.UTC(2026, 11, 1);
    const cur = new Date(now + 3 * 86_400_000).toISOString();
    const r = nextBoostEnd(now, cur, 7);
    expect(r.startsAt).toBe(now + 3 * 86_400_000);
    expect(r.endsAt).toBe(now + 10 * 86_400_000);
    expect(nextBoostEnd(now, new Date(now - 1000).toISOString(), 7).startsAt).toBe(now);
  });
  it("extends plans from the current end when still active", () => {
    const now = Date.UTC(2026, 11, 1);
    expect(planEnd(now, 30, null)).toBe(now + 30 * 86_400_000);
    expect(planEnd(now, 30, new Date(now + 5 * 86_400_000).toISOString())).toBe(now + 35 * 86_400_000);
  });
  it("only allows slips when awaiting payment or rejected", () => {
    expect(canUploadSlip("awaiting_payment")).toBe(true);
    expect(canUploadSlip("rejected")).toBe(true);
    for (const s of ["awaiting_review", "approved", "cancelled", "refunded"]) expect(canUploadSlip(s)).toBe(false);
  });
  it("computes the platform share to the satang and clamps the percentage", () => {
    expect(platformFee(1500, 20)).toBe(300);
    expect(platformFee(999.99, 15)).toBe(150);
    expect(platformFee(1000, 99)).toBe(600);
    expect(platformFee(1000, -5)).toBe(0);
  });
  it("lists monthly invoice periods and due dates", () => {
    expect(invoicePeriods("2026-12-15", "2027-03-10")).toEqual(["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]);
    expect(dueDateFor("2027-02-01", 5)).toBe("2027-02-05");
    expect(dueDateFor("2027-02-01", 31)).toBe("2027-02-28");
  });
});

describe("contracts", () => {
  const base = { listingId: "l", ownerId: "o", tenantId: "t", rent: 25000, deposit: 50000, start: "2026-12-10", end: "2027-12-09", dueDay: 5, template: "x" };
  it("hash is stable and changes with any term", () => {
    expect(termsHash(base)).toBe(termsHash({ ...base }));
    for (const patch of [{ rent: 25001 }, { deposit: 0 }, { end: "2027-12-10" }, { tenantId: "u" }, { dueDay: 6 }]) expect(termsHash({ ...base, ...patch })).not.toBe(termsHash(base));
    expect(termsHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("validates terms", () => {
    const ok = { rent: 25000, deposit: 50000, start: "2026-12-10", end: "2027-12-09", dueDay: 5 };
    expect(validateTerms(ok, "2026-12-01")).toBeNull();
    expect(validateTerms({ ...ok, rent: 0 }, "2026-12-01")).toBe("err_contract_rent");
    expect(validateTerms({ ...ok, deposit: 200000 }, "2026-12-01")).toBe("err_contract_deposit");
    expect(validateTerms({ ...ok, end: "2026-12-10" }, "2026-12-01")).toBe("err_contract_dates");
    expect(validateTerms({ ...ok, start: "2026-11-01" }, "2026-12-01")).toBe("err_contract_dates");
    expect(validateTerms({ ...ok, end: "2030-01-01" }, "2026-12-01")).toBe("err_contract_long");
    expect(validateTerms({ ...ok, dueDay: 31 }, "2026-12-01")).toBe("err_contract_dueday");
  });
  it("requires a real-looking full name", () => {
    expect(validSignerName("สมชาย ใจดี")).toBe(true);
    expect(validSignerName("A")).toBe(false);
    expect(validSignerName("Somchai")).toBe(false);
  });
});

const offer = (t: OfferInput["offer_type"], extra: Partial<OfferInput> = {}): OfferInput => ({ offer_type: t, price_thb: 10000, ...extra });
describe("new offer types", () => {
  it("every type is known and searchable", () => {
    expect(OFFER_TYPES).toHaveLength(13);
    const all = Object.values(MODE_OFFERS).flat();
    for (const t of OFFER_TYPES) if (t !== "rent_short" || true) expect(all).toContain(t);
  });
  it("coliving needs rooms; 3+ rooms get the notice flag", () => {
    expect(checkOffer(offer("coliving")).errors).toContain("err_offer_rooms");
    expect(checkOffer(offer("coliving", { details: { rooms_total: 2 } })).flags).not.toContain("flag_coliving_rules");
    expect(checkOffer(offer("coliving", { details: { rooms_total: 4 } })).flags).toContain("flag_coliving_rules");
  });
  it("hourly space must confirm no overnight stays", () => {
    expect(checkOffer(offer("space_hourly", { price_unit: "hour", details: { min_hours: 2 } })).errors).toContain("err_offer_no_overnight");
    expect(checkOffer(offer("space_hourly", { price_unit: "hour", details: { min_hours: 2, no_overnight: true } })).errors).toEqual([]);
    expect(checkOffer(offer("space_hourly", { price_unit: "week", details: { min_hours: 2, no_overnight: true } })).errors).toContain("err_offer_unit");
  });
  it("parking needs the building-rule confirmation", () => {
    expect(checkOffer(offer("parking")).errors).toContain("err_offer_condo_rule");
    expect(checkOffer(offer("parking", { details: { condo_rule_checked: true } })).errors).toEqual([]);
  });
  it("land lease: years within the legal max and not ALRO land", () => {
    expect(checkOffer(offer("land_lease", { lease_years: 31, details: { not_spk: true } })).errors).toContain("err_offer_lease_years");
    expect(checkOffer(offer("land_lease", { lease_years: 10, details: {} })).errors).toContain("err_offer_not_spk");
    expect(checkOffer(offer("land_lease", { lease_years: 10, details: { not_spk: true } })).flags).toContain("flag_lease_must_register");
    expect(checkOffer(offer("land_lease", { lease_years: 2, details: { not_spk: true } }), DEFAULT_LEGAL).errors).toEqual([]);
  });
  it("sale & leaseback needs rent and term", () => {
    expect(checkOffer(offer("sale_leaseback")).errors).toEqual(["err_offer_leaseback_rent", "err_offer_leaseback_months"]);
    expect(checkOffer(offer("sale_leaseback", { details: { leaseback_rent_thb: 20000, leaseback_months: 24 } })).errors).toEqual([]);
  });
  it("best offer closing date must be within 90 days", () => {
    const d = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);
    expect(checkOffer(offer("best_offer", { details: { closes_on: d(30) } })).errors).toEqual([]);
    expect(checkOffer(offer("best_offer", { details: { closes_on: d(-1) } })).errors).toContain("err_offer_closes_on");
    expect(checkOffer(offer("best_offer", { details: { closes_on: d(91) } })).errors).toContain("err_offer_closes_on");
    expect(checkOffer(offer("best_offer")).errors).toContain("err_offer_closes_on");
  });
  it("investor listings cap the yearly return at 15% and need registration", () => {
    const ok = { annual_return_pct: 12, term_months: 12, deal_kind: "mortgage" as const, registered_at_land_office: true };
    expect(checkOffer(offer("investor_wanted", { details: ok })).errors).toEqual([]);
    expect(checkOffer(offer("investor_wanted", { details: { ...ok, annual_return_pct: 15.5 } })).errors).toContain("err_offer_return_cap");
    expect(checkOffer(offer("investor_wanted", { details: { ...ok, registered_at_land_office: false } })).errors).toContain("err_offer_registered");
    expect(checkOffer(offer("investor_wanted", { details: ok })).flags).toContain("flag_investor_no_custody");
  });
  it("extras round-trip through the form", () => {
    const x = extrasFromDetails("investor_wanted", { annual_return_pct: 9, term_months: 6, deal_kind: "mortgage", registered_at_land_office: true });
    expect(x).toEqual({ annual_return_pct: "9", term_months: "6", deal_kind: "mortgage", registered_at_land_office: "1" });
    expect(extrasToDetails("investor_wanted", x)).toEqual({ annual_return_pct: 9, term_months: 6, deal_kind: "mortgage", registered_at_land_office: true });
    expect(Object.keys(EXTRAS)).toHaveLength(7);
  });
});
