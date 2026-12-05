import { describe, expect, it } from "vitest";
import { canMoveDeal, dealKindsOf, kindFitsDeal, commissionAmount, commissionHash, DEFAULT_DEAL_SETTINGS as S, invoiceFor, isLeakCandidate, parseDealSettings, tailUntil, validateCommission, validCompletedOn, validDealPrice } from "@/lib/deals/rules";

describe("validateCommission", () => {
  it("ขาย: % ในช่วง + tail", () => {
    expect(validateCommission({ kind: "pct", value: 3, tailDays: 180 }, "sale", S)).toBeNull();
    expect(validateCommission({ kind: "pct", value: 3.01, tailDays: 180 }, "sale", S)).toBe("err_commission_range");
    expect(validateCommission({ kind: "pct", value: 0.5, tailDays: 180 }, "sale", S)).toBe("err_commission_range");
  });
  it("เช่า: เดือนในช่วง และห้ามใช้ %", () => {
    expect(validateCommission({ kind: "rent_months", value: 1, tailDays: 90 }, "rent", S)).toBeNull();
    expect(validateCommission({ kind: "rent_months", value: 2, tailDays: 90 }, "rent", S)).toBe("err_commission_range");
    expect(validateCommission({ kind: "pct", value: 1, tailDays: 90 }, "rent", S)).toBe("err_commission_kind");
    expect(validateCommission({ kind: "rent_months", value: 1, tailDays: 90 }, "sale", S)).toBe("err_commission_kind");
  });
  it("คงที่ + tail ต่ำสุด/สูงสุด + ค่าไม่ใช่ตัวเลข", () => {
    expect(validateCommission({ kind: "fixed", value: 50000, tailDays: 30 }, "sale", S)).toBeNull();
    expect(validateCommission({ kind: "fixed", value: 200_000_000, tailDays: 30 }, "sale", S)).toBe("err_commission_range");
    expect(validateCommission({ kind: "fixed", value: 1, tailDays: 29 }, "sale", S)).toBe("err_commission_tail");
    expect(validateCommission({ kind: "fixed", value: 1, tailDays: 366 }, "sale", S)).toBe("err_commission_tail");
    expect(validateCommission({ kind: "fixed", value: 1, tailDays: 30.5 }, "sale", S)).toBe("err_commission_tail");
    expect(validateCommission({ kind: "pct", value: "abc", tailDays: 90 }, "sale", S)).toBe("err_commission_value");
    expect(validateCommission({ kind: "bogus", value: 1, tailDays: 90 }, "sale", S)).toBe("err_commission_kind");
  });
});

describe("dealKindsOf / kindFitsDeal", () => {
  it("แปลงชนิดข้อเสนอเป็นชนิดดีล", () => {
    expect(dealKindsOf(["sale"])).toEqual(["sale"]);
    expect(dealKindsOf(["rent", "rent_short"])).toEqual(["rent"]);
    expect(dealKindsOf(["sale", "rent"])).toEqual(["sale", "rent"]);
    expect(dealKindsOf(["down_transfer"])).toEqual(["sale"]);
    expect(dealKindsOf([])).toEqual([]);
  });
  it("ประกาศทั้งขายและเช่า: ใช้ % หรือ เดือนได้", () => {
    expect(validateCommission({ kind: "pct", value: 2, tailDays: 90 }, ["sale", "rent"], S)).toBeNull();
    expect(validateCommission({ kind: "rent_months", value: 1, tailDays: 90 }, ["sale", "rent"], S)).toBeNull();
    expect(validateCommission({ kind: "fixed", value: 100, tailDays: 90 }, [], S)).toBe("err_commission_kind");
  });
  it("kindFitsDeal", () => {
    expect(kindFitsDeal("pct", "rent")).toBe(false);
    expect(kindFitsDeal("rent_months", "sale")).toBe(false);
    expect(kindFitsDeal("fixed", "sale")).toBe(true);
  });
});

describe("commissionAmount / invoiceFor", () => {
  it("คำนวณตามชนิด", () => {
    expect(commissionAmount({ kind: "pct", value: 3 }, 5_000_000)).toBe(150000);
    expect(commissionAmount({ kind: "rent_months", value: 1 }, 25000)).toBe(25000);
    expect(commissionAmount({ kind: "fixed", value: 40000 }, 9_000_000)).toBe(40000);
    expect(commissionAmount({ kind: "pct", value: 3 }, 0)).toBe(0);
  });
  it("เจ้าของโพสต์เอง: NSpace ได้ 100% + VAT 7%", () => {
    const i = invoiceFor(150000, 100, 7);
    expect(i).toEqual({ commission: 150000, platform: 150000, agentShare: 0, vat: 10500, total: 160500 });
  });
  it("ตัวแทน: NSpace 25% ที่เหลือเป็นของตัวแทน (ผลรวมตรง)", () => {
    const i = invoiceFor(150000, 25, 7);
    expect(i.platform).toBe(37500);
    expect(i.agentShare).toBe(112500);
    expect(i.platform + i.agentShare).toBe(i.commission);
    expect(i.vat).toBe(2625);
    expect(i.total).toBe(40125);
  });
  it("ปัดสตางค์และจำกัดสัดส่วน", () => {
    expect(invoiceFor(100.005, 100, 7).vat).toBeCloseTo(7, 1);
    expect(invoiceFor(1000, 150, 0).platform).toBe(1000);
    expect(invoiceFor(1000, -5, 0).platform).toBe(0);
  });
});

describe("tail / hash / สถานะ / วันที่", () => {
  it("tailUntil", () => expect(tailUntil("2026-01-01T00:00:00Z", 180)).toBe("2026-06-30"));
  it("hash เปลี่ยนเมื่อเนื้อหาเปลี่ยน และคงที่เมื่อเท่าเดิม", () => {
    const b = { listingId: "l", ownerId: "o", kind: "pct", value: 3, tailDays: 180, template: "t" };
    expect(commissionHash(b)).toBe(commissionHash({ ...b }));
    expect(commissionHash(b)).not.toBe(commissionHash({ ...b, value: 2 }));
    expect(commissionHash(b)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("เปลี่ยนสถานะได้เฉพาะทางที่อนุญาต", () => {
    expect(canMoveDeal("open", "review")).toBe(true);
    expect(canMoveDeal("review", "invoiced")).toBe(true);
    expect(canMoveDeal("open", "paid")).toBe(false);
    expect(canMoveDeal("paid", "cancelled")).toBe(false);
    expect(canMoveDeal("cancelled", "open")).toBe(false);
    expect(canMoveDeal("zzz", "open")).toBe(false);
  });
  it("วันที่โอน/ราคา", () => {
    expect(validCompletedOn("2026-12-05", "2026-12-05")).toBe(true);
    expect(validCompletedOn("2026-12-07", "2026-12-05")).toBe(false);
    expect(validCompletedOn("2020-01-01", "2026-12-05")).toBe(false);
    expect(validCompletedOn("12/05/2026", "2026-12-05")).toBe(false);
    expect(validDealPrice(1)).toBe(true);
    expect(validDealPrice(0)).toBe(false);
    expect(validDealPrice(NaN)).toBe(false);
  });
});

describe("หลุดระบบ + ตั้งค่า", () => {
  it("leak: ต้องมีข้อตกลงค่านายหน้า, ไม่มีดีล, และชนะ/ขายแล้ว", () => {
    expect(isLeakCandidate({ leadStage: "won", hasDeal: false, hasCommission: true })).toBe(true);
    expect(isLeakCandidate({ listingStatus: "sold", hasDeal: false, hasCommission: true })).toBe(true);
    expect(isLeakCandidate({ leadStage: "won", hasDeal: true, hasCommission: true })).toBe(false);
    expect(isLeakCandidate({ leadStage: "won", hasDeal: false, hasCommission: false })).toBe(false);
    expect(isLeakCandidate({ leadStage: "viewing", hasDeal: false, hasCommission: true })).toBe(false);
  });
  it("parseDealSettings: ค่าเสียใช้ default", () => {
    expect(parseDealSettings(null)).toEqual(S);
    expect(parseDealSettings({ sale_pct_max: "5", tail_days_max: "abc" }).salePctMax).toBe(5);
    expect(parseDealSettings({ tail_days_max: "abc" }).tailDaysMax).toBe(S.tailDaysMax);
  });
});
