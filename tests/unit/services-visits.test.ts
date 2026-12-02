import { describe, expect, it } from "vitest";
import {
  hasReport, isRequestable, isVisitFlow, payoutOf, payoutReady, repairBrief, repairRange, reportCoverage, reportScore, schedulePhases, endDateOf,
  sectionStats, severityCounts, visitPlan, visitPrice, visitStepIndex, canTransition,
} from "@/lib/services/rules";

const labels = { once: "do", survey: "survey", report: "report", visit: (n: number) => `visit ${n}` };

describe("visit flows", () => {
  it("knows which flows are visit-based", () => {
    expect(["report", "once", "recurring"].every(isVisitFlow)).toBe(true);
    expect(isVisitFlow("project") || isVisitFlow("referral")).toBe(false);
  });
  it("prices: fixed, per sqm, and unrequestable cases", () => {
    expect(visitPrice({ price_mode: "fixed", base_price: 3500 }, null)).toBe(3500);
    expect(visitPrice({ price_mode: "per_sqm", base_price: 60 }, 120.5)).toBe(7230);
    expect(visitPrice({ price_mode: "per_sqm", base_price: 60 }, null)).toBeNull();
    expect(visitPrice({ price_mode: "per_sqm", base_price: 60 }, 0)).toBeNull();
    expect(visitPrice({ price_mode: "quote", base_price: 3500 }, 100)).toBeNull();
    expect(visitPrice({ price_mode: "fixed", base_price: null }, 100)).toBeNull();
    expect(visitPrice({ price_mode: "fixed", base_price: 0 }, 100)).toBeNull();
    expect(visitPrice({ price_mode: "per_sqm", base_price: 1_000_000 }, 1000)).toBeNull(); // เกินเพดาน 100 ล้าน
  });
  it("requestable = active + project, or priced visit flow", () => {
    expect(isRequestable({ active: true, flow: "project", base_price: null })).toBe(true);
    expect(isRequestable({ active: true, flow: "report", base_price: null })).toBe(false);
    expect(isRequestable({ active: true, flow: "report", base_price: 3000 })).toBe(true);
    expect(isRequestable({ active: false, flow: "once", base_price: 3000 })).toBe(false);
    expect(isRequestable({ active: true, flow: "referral", base_price: null })).toBe(true);   // ส่งต่อพันธมิตร: เปิดได้เมื่อมีพันธมิตร (ตรวจตอนเปิด)
  });
  it("plans sum to 100% for every flow and visit count", () => {
    for (const flow of ["report", "once", "recurring"]) for (const visits of [1, 2, 3, 4, 7, 52]) {
      const p = visitPlan(flow, { visits, every: 7 }, labels);
      expect(p.reduce((s, x) => s + x.weight, 0)).toBe(100);
      expect(p.every((x) => x.days >= 1 && x.weight >= 1)).toBe(true);
    }
    const rec = visitPlan("recurring", { visits: 4, every: 7 }, labels);
    expect(rec.map((p) => p.title)).toEqual(["visit 1", "visit 2", "visit 3", "visit 4"]);
    expect(endDateOf("2026-12-01", rec)).toBe("2026-12-28");   // 4 รอบ × 7 วัน
    expect(schedulePhases("2026-12-01", rec)[1].planned_start).toBe("2026-12-08");
    expect(visitPlan("report", { visits: 1, every: 7 }, labels).map((p) => p.title)).toEqual(["survey", "report"]);
    expect(visitPlan("once", { visits: 9, every: 7 }, labels)).toHaveLength(1);
  });
  it("visit state machine: matched→awaiting_deposit and accepted→closed are allowed; shortcuts are not", () => {
    expect(canTransition("matched", "awaiting_deposit")).toBe(true);
    expect(canTransition("accepted", "closed")).toBe(true);
    expect(canTransition("requested", "awaiting_deposit")).toBe(false);
    expect(canTransition("awaiting_deposit", "in_progress")).toBe(false);   // ต้องผ่านการชำระ (scheduled)
    expect(canTransition("in_progress", "accepted")).toBe(false);
    expect(visitStepIndex("closed")).toBe(5);
    expect(visitStepIndex("awaiting_deposit")).toBe(1);
  });
  it("hasReport: report flow, or a visit flow with section templates", () => {
    expect(hasReport({ flow: "report", checklist: [] })).toBe(true);
    expect(hasReport({ flow: "recurring", checklist: [{ th: "ก", en: "a" }] })).toBe(true);
    expect(hasReport({ flow: "recurring", checklist: [] })).toBe(false);
    expect(hasReport({ flow: "project", checklist: [{ th: "ก", en: "a" }] })).toBe(false);
  });
});

describe("inspection report maths", () => {
  const fs = [
    { section: "A", severity: "ok", cost_min: null, cost_max: null, title: "fine" },
    { section: "B", severity: "minor", cost_min: 500, cost_max: 800, title: "small" },
    { section: "B", severity: "major", cost_min: 4000, cost_max: null, title: "bigger" },
    { section: "C", severity: "critical", cost_min: 10000, cost_max: 25000, title: "urgent" },
    { section: "D", severity: "ok", cost_min: 99999, cost_max: 99999, title: "ok ignores cost" },
  ];
  it("score = 100 minus penalties, floored at 0", () => {
    expect(reportScore([])).toBe(100);
    expect(reportScore(fs)).toBe(100 - 2 - 7 - 15);
    expect(reportScore(Array.from({ length: 20 }, () => ({ severity: "critical" })))).toBe(0);
    expect(reportScore([{ severity: "weird" }])).toBe(100);
  });
  it("counts, section worst-case and coverage", () => {
    expect(severityCounts(fs)).toEqual({ ok: 2, minor: 1, major: 1, critical: 1 });
    const st = sectionStats(fs);
    expect(st.find((s) => s.section === "B")).toMatchObject({ worst: "major", count: 2 });
    expect(st.find((s) => s.section === "A")).toMatchObject({ worst: "ok", count: 0 });
    expect(reportCoverage(["A", "B", "C", "D", "E"], fs)).toEqual(["E"]);
    expect(reportCoverage([], fs)).toEqual([]);
  });
  it("repair range sums non-ok findings; a single figure counts as a point range", () => {
    expect(repairRange(fs)).toEqual({ min: 500 + 4000 + 10000, max: 800 + 4000 + 25000 });
    expect(repairRange([{ severity: "minor", cost_min: null, cost_max: null }])).toEqual({ min: 0, max: 0 });
    expect(repairRange([{ severity: "minor", cost_min: 900, cost_max: 100 }])).toEqual({ min: 100, max: 900 });
  });
  it("repair brief lists only major/critical", () => {
    const b = repairBrief(fs);
    expect(b.split("\n")).toHaveLength(2);
    expect(b).toContain("[C] urgent");
    expect(b).not.toContain("small");
  });
});

describe("provider payouts", () => {
  it("net = gross − fee, always adds up", () => {
    expect(payoutOf(10000, 12)).toEqual({ gross: 10000, fee: 1200, net: 8800 });
    expect(payoutOf(3333.33, 15)).toEqual({ gross: 3333.33, fee: 500, net: 2833.33 });
    const p = payoutOf(12345.67, 18.5);
    expect(Math.round((p.gross - p.fee - p.net) * 100)).toBe(0);
    expect(payoutOf(5000, 0)).toEqual({ gross: 5000, fee: 0, net: 5000 });
  });
  it("only payable once the customer's money covers the net", () => {
    expect(payoutReady(8800, 8800)).toBe(true);
    expect(payoutReady(9000, 8800)).toBe(true);
    expect(payoutReady(8799.99, 8800)).toBe(false);
    expect(payoutReady(0, 8800)).toBe(false);
  });
});

import { buildBusinessReport, type ROrder } from "@/lib/services/report";

describe("business report", () => {
  const base = { service_code: "renovation", provider_id: "p1", total_thb: 100000, fee_thb: 12000, matched_at: null, signed_at: null, started_at: null, ready_at: null, accepted_at: null, start_date: null, end_date: null } as const;
  const o = (id: string, over: Partial<ROrder>): ROrder => ({ id, status: "requested", created_at: "2026-12-01T03:00:00Z", ...base, ...over } as ROrder);
  const rep = (orders: ROrder[], extra: Partial<Parameters<typeof buildBusinessReport>[0]> = {}) => buildBusinessReport({ orders, paidMilestones: [], logs: [], flows: { renovation: "project", inspect_handover: "report" }, payouts: [], disputes: 0, providers: [{ id: "p1", name: "ทีม A", rating_avg: 4.5, rating_count: 2 }], today: "2026-12-20", ...extra });
  it("builds the funnel and money from real rows only", () => {
    const orders = [
      o("1", {}),
      o("2", { matched_at: "2026-12-02T03:00:00Z" }),
      o("3", { matched_at: "2026-12-03T03:00:00Z", signed_at: "2026-12-04T03:00:00Z", status: "in_progress", started_at: "2026-12-05T03:00:00Z" }),
      o("4", { matched_at: "2026-12-03T03:00:00Z", signed_at: "2026-12-04T03:00:00Z", started_at: "2026-12-05T03:00:00Z", ready_at: "2026-12-10T03:00:00Z", accepted_at: "2026-12-11T03:00:00Z", status: "closed", start_date: "2026-12-05", end_date: "2026-12-12", total_thb: 50000, fee_thb: 6000 }),
      o("5", { signed_at: "2026-12-04T03:00:00Z", status: "cancelled" }),
    ];
    const r = rep(orders, { paidMilestones: [{ amount_thb: 30000 }, { amount_thb: 20000 }] });
    expect(r.funnel).toEqual({ requested: 5, matched: 3, signed: 3, started: 2, accepted: 1 });
    expect(r.gmv).toBe(150000);              // 100000 + 50000 (ไม่นับที่ยกเลิก)
    expect(r.collected).toBe(50000);
    expect(r.fees).toBe(6000);               // เฉพาะที่รับมอบแล้ว
    expect(r.daysToAccept).toBe(10);
    expect(r.onTimeRate).toBe(100);          // ส่งมอบ 10 ธ.ค. ก่อนกำหนด 12 ธ.ค.
    expect(r.byType[0]).toMatchObject({ code: "renovation", orders: 5 });
    expect(r.byProvider[0]).toMatchObject({ id: "p1", jobs: 5, accepted: 1, gmv: 50000 });
  });
  it("daily-report compliance counts only project jobs and caps at one per day", () => {
    const orders = [o("a", { started_at: "2026-12-05T03:00:00Z", ready_at: "2026-12-08T03:00:00Z" }), o("b", { service_code: "inspect_handover", started_at: "2026-12-05T03:00:00Z" })];
    const logs = [{ order_id: "a", log_date: "2026-12-05" }, { order_id: "a", log_date: "2026-12-06" }, { order_id: "a", log_date: "2026-12-06" }, { order_id: "b", log_date: "2026-12-05" }];
    expect(rep(orders, { logs }).logRate).toBe(50);   // 2 วันจาก 4 วัน (5–8 ธ.ค.)
    expect(rep([o("b", { service_code: "inspect_handover", started_at: "2026-12-05T03:00:00Z" })]).logRate).toBeNull();
  });
  it("payout totals and empty input stay safe", () => {
    const r = rep([], { payouts: [{ status: "pending", gross_thb: 100, fee_thb: 10, net_thb: 90, provider_id: "p1" }, { status: "paid", gross_thb: 200, fee_thb: 20, net_thb: 180, provider_id: "p1" }] });
    expect(r.payouts).toEqual({ pendingN: 1, pendingNet: 90, paidN: 1, paidNet: 180 });
    expect([r.gmv, r.daysToAccept, r.onTimeRate, r.logRate, r.disputeRate]).toEqual([0, null, null, null, null]);
  });
});

import { needsSummary, parseOptions, recheckProgress, usesFiles } from "@/lib/services/rules";
import { deliverableLinkOk, sniffDeliverable } from "@/lib/services/deliverables";

describe("12-F: add-ons, per-unit price, delivery modes, re-check, file checks", () => {
  const opts = [{ code: "termite", th: "ปลวก", en: "Termite", price: 1500 }, { code: "thermal", th: "ความร้อน", en: "Thermal", price: 2500 }];
  it("parses add-ons strictly (duplicates, bad codes, non-positive prices dropped)", () => {
    expect(parseOptions([...opts, { code: "termite", th: "ซ้ำ", en: "dup", price: 1 }, { code: "Bad Code", th: "x", en: "x", price: 5 }, { code: "free", th: "ฟรี", en: "free", price: 0 }, null])).toEqual(opts);
    expect(parseOptions("nope")).toEqual([]);
    expect(parseOptions(Array.from({ length: 30 }, (_, i) => ({ code: `o${i}`, th: "a", en: "a", price: 1 })))).toHaveLength(12);
  });
  it("prices fixed / per-sqm / per-unit plus chosen add-ons; unknown add-on refuses", () => {
    expect(visitPrice({ price_mode: "fixed", base_price: 6500, options: opts }, null, { optionCodes: ["termite", "thermal"] })).toBe(10500);
    expect(visitPrice({ price_mode: "fixed", base_price: 6500, options: opts }, null, { optionCodes: ["termite", "termite"] })).toBe(8000);   // เลือกซ้ำนับครั้งเดียว
    expect(visitPrice({ price_mode: "per_sqm", base_price: 45, options: opts }, 100)).toBe(4500);
    expect(visitPrice({ price_mode: "per_unit", base_price: 300, options: [] }, null, { units: 3 })).toBe(900);
    expect(visitPrice({ price_mode: "per_unit", base_price: 300, options: [] }, null, {})).toBeNull();
    expect(visitPrice({ price_mode: "per_unit", base_price: 300, options: [] }, null, { units: 0 })).toBeNull();
    expect(visitPrice({ price_mode: "fixed", base_price: 6500, options: opts }, null, { optionCodes: ["ghost"] })).toBeNull();
  });
  it("delivery modes: findings / files / both", () => {
    const rep = { flow: "report", checklist: [{ th: "ก", en: "a" }] };
    expect(hasReport({ ...rep, report_mode: "findings" })).toBe(true);
    expect(hasReport({ ...rep, report_mode: "files" })).toBe(false);
    expect(hasReport({ ...rep, report_mode: "both" })).toBe(true);
    expect(usesFiles({ flow: "report", report_mode: "files" })).toBe(true);
    expect(usesFiles({ flow: "report", report_mode: "findings" })).toBe(false);
    expect(usesFiles({ flow: "project", report_mode: "files" })).toBe(false);
    expect(needsSummary({ flow: "report", checklist: [], report_mode: "files" })).toBe(true);
    expect(needsSummary({ flow: "once", checklist: [], report_mode: "findings" })).toBe(false);
  });
  it("re-check progress counts only non-ok findings", () => {
    const fs = [{ severity: "ok" }, { severity: "major", fix_status: "fixed" }, { severity: "minor", fix_status: "not_fixed" }, { severity: "critical", fix_status: null }];
    expect(recheckProgress(fs)).toEqual({ fixed: 1, notFixed: 1, pending: 1, total: 3 });
    expect(recheckProgress([])).toEqual({ fixed: 0, notFixed: 0, pending: 0, total: 0 });
  });
  it("delivered files: trusts bytes, not names; links must be https on allowed hosts", () => {
    const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(40)]);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]);
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40)]);
    expect(sniffDeliverable(pdf, "pdf")).toBe("application/pdf");
    expect(sniffDeliverable(pdf, "jpg")).toBeNull();                      // นามสกุลไม่ตรงเนื้อไฟล์
    expect(sniffDeliverable(jpg, "jpeg")).toBe("image/jpeg");
    expect(sniffDeliverable(zip, "docx")).toContain("wordprocessingml");
    expect(sniffDeliverable(zip, "exe")).toBeNull();
    expect(sniffDeliverable(Buffer.from("plain text file contents"), "pdf")).toBeNull();
    expect(deliverableLinkOk("https://youtu.be/abc123")).toBe("https://youtu.be/abc123");
    expect(deliverableLinkOk("https://my.matterport.com/show/?m=x")).toContain("matterport");
    expect(deliverableLinkOk("http://youtube.com/watch?v=1")).toBeNull();
    expect(deliverableLinkOk("https://evil.example.com/a.pdf")).toBeNull();
    expect(deliverableLinkOk("https://youtube.com.evil.com/x")).toBeNull();   // โดเมนปลอมที่ขึ้นต้นเหมือนกัน
    expect(deliverableLinkOk("https://user:pw@youtube.com/x")).toBeNull();
    expect(deliverableLinkOk("javascript:alert(1)")).toBeNull();
  });
});
