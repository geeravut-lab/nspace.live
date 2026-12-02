import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyCredit, canTransition, endDateOf, inspectionOutcome, isFinal, maskContacts, contactsHidden, milestonePlan, missingLogDates, ORDER_STATUSES, parsePhases, parseQuoteItems, parseRatings,
  plannedProgress, platformFee, progressSeries, schedulePhases, silentStage, stepIndex, TRANSITIONS, validateSplit,
} from "@/lib/services/rules";

describe("service order transitions", () => {
  it("TypeScript table equals the database function (migration)", () => {
    // นิยามล่าสุดของฟังก์ชัน = ไฟล์ migration ท้ายสุดที่ประกาศมัน
    const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort().reverse();
    const sql = readFileSync(`supabase/migrations/${files.find((f) => readFileSync(`supabase/migrations/${f}`, "utf8").includes("create or replace function public.service_order_transition_ok"))!}`, "utf8");
    const body = sql.slice(sql.indexOf("service_order_transition_ok"), sql.indexOf("as t(x, y)"));
    const pairs = [...body.matchAll(/\('([a-z_]+)','([a-z_]+)'\)/g)].map((m) => `${m[1]}>${m[2]}`).sort();
    const ts = Object.entries(TRANSITIONS).flatMap(([a, bs]) => bs.map((b) => `${a}>${b}`)).sort();
    expect(ts).toEqual(pairs);
  });
  it("final states have no way out; every status is known", () => {
    expect(TRANSITIONS.closed).toEqual([]);
    expect(TRANSITIONS.cancelled).toEqual([]);
    expect(isFinal("closed") && isFinal("cancelled") && !isFinal("warranty")).toBe(true);
    for (const s of ORDER_STATUSES) expect(typeof stepIndex(s)).toBe("number");
  });
  it("the happy path is allowed; shortcuts are not", () => {
    const path = ["requested", "matched", "survey", "quoted", "awaiting_deposit", "scheduled", "in_progress", "ready_for_inspection", "accepted", "awaiting_retention", "warranty", "closed"];
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i], path[i + 1])).toBe(true);
    expect(canTransition("requested", "in_progress")).toBe(false);
    expect(canTransition("quoted", "scheduled")).toBe(false);          // ต้องผ่านการชำระมัดจำ
    expect(canTransition("in_progress", "accepted")).toBe(false);      // ต้องผ่านการตรวจรับ
    expect(canTransition("closed", "in_progress")).toBe(false);
    expect(canTransition("nope", "closed")).toBe(false);
  });
});

describe("quote + milestones", () => {
  it("parses a valid quote and rejects bad rows", () => {
    const ok = parseQuoteItems([{ desc: "ปูกระเบื้องห้องน้ำ", qty: 12.5, unit: "ตร.ม.", unitPrice: 1200 }, { desc: "ทาสี", qty: 1, unit: "งาน", unitPrice: 15000.555 }]);
    expect(ok?.subtotal).toBe(30000.56); // 12.5×1200 = 15000 + 15000.56 (ปัดสตางค์)
    for (const bad of [[], [{ desc: "x", qty: 1, unit: "", unitPrice: 1 }], [{ desc: "งานดี", qty: 0, unit: "", unitPrice: 1 }], [{ desc: "<b>งาน</b>", qty: 1, unit: "", unitPrice: 1 }], [{ desc: "งานดี", qty: 1, unit: "", unitPrice: -5 }], [{ desc: "งานดี", qty: 1, unit: "", unitPrice: 0 }], "x", null]) expect(parseQuoteItems(bad as never)).toBeNull();
  });
  it("split rules: sum 100, deposit cap, retention floor", () => {
    const base = { retention: 10 };
    expect(validateSplit({ deposit: 30, progress: 40, handover: 20, retention: 10 }, base)).toBe(true);
    expect(validateSplit({ deposit: 50, progress: 20, handover: 20, retention: 10 }, base)).toBe(true);
    expect(validateSplit({ deposit: 60, progress: 10, handover: 20, retention: 10 }, base)).toBe(false);   // มัดจำเกิน 50
    expect(validateSplit({ deposit: 30, progress: 50, handover: 19, retention: 0 }, base)).toBe(false);    // เงินประกันต่ำกว่าแม่แบบ
    expect(validateSplit({ deposit: 30, progress: 40, handover: 20, retention: 11 }, base)).toBe(false);   // ไม่ครบ 100
    expect(validateSplit({ deposit: NaN, progress: 40, handover: 20, retention: 10 }, base)).toBe(false);
  });
  it("milestone amounts always add up to the total (cents), seq follows the template slot, zero parts are skipped", () => {
    const m = milestonePlan(100_000, { deposit: 30, progress: 40, handover: 20, retention: 10 });
    expect(m.map((x) => [x.seq, x.kind, x.amount])).toEqual([[1, "deposit", 30000], [2, "progress", 40000], [3, "handover", 20000], [4, "retention", 10000]]);
    const odd = milestonePlan(33_333.33, { deposit: 33.33, progress: 33.33, handover: 23.34, retention: 10 });
    expect(Math.round(odd.reduce((s, x) => s + x.amount, 0) * 100) / 100).toBe(33333.33);
    const z = milestonePlan(1000, { deposit: 50, progress: 0, handover: 50, retention: 0 });
    expect(z.map((x) => x.kind)).toEqual(["deposit", "handover"]);
    expect(z.reduce((s, x) => s + x.amount, 0)).toBe(1000);
    expect(platformFee(100_000, 12)).toBe(12_000);
    expect(platformFee(100_000, 999)).toBe(60_000);
  });
  it("credit from a negative change order comes off unpaid milestones from the end, never the retention", () => {
    const ms = [{ id: "a", seq: 1, kind: "deposit", amount_thb: 30000, status: "paid" }, { id: "b", seq: 2, kind: "progress", amount_thb: 40000, status: "planned" }, { id: "c", seq: 3, kind: "handover", amount_thb: 20000, status: "planned" }, { id: "d", seq: 4, kind: "retention", amount_thb: 10000, status: "planned" }];
    expect(applyCredit(ms, -5000)).toEqual([{ id: "c", amount: 15000 }]);
    expect(applyCredit(ms, -25000)).toEqual([{ id: "c", amount: 0 }, { id: "b", amount: 35000 }]);
    expect(applyCredit(ms, -70000)).toBeNull(); // เกินที่หักได้ (มัดจำจ่ายแล้ว/เงินประกันไม่แตะ)
  });
});

describe("phases, schedule and progress curve", () => {
  const phases = [{ title: "สำรวจ", weight: 20, days: 1 }, { title: "ทำงานหลัก", weight: 60, days: 3 }, { title: "ส่งมอบ", weight: 20, days: 1 }];
  it("validates phases (weights sum to 100)", () => {
    expect(parsePhases(phases)).toHaveLength(3);
    expect(parsePhases([{ title: "a", weight: 50, days: 1 }])).toBeNull();
    expect(parsePhases([{ title: "", weight: 100, days: 1 }])).toBeNull();
    expect(parsePhases([{ title: "a", weight: 100, days: 0 }])).toBeNull();
    expect(parsePhases([])).toBeNull();
  });
  it("schedules phases back to back and finds the end date", () => {
    const s = schedulePhases("2026-12-10", phases);
    expect(s.map((p) => [p.planned_start, p.planned_end])).toEqual([["2026-12-10", "2026-12-10"], ["2026-12-11", "2026-12-13"], ["2026-12-14", "2026-12-14"]]);
    expect(endDateOf("2026-12-10", phases)).toBe("2026-12-14");
  });
  it("planned progress rises with the days and reaches 100", () => {
    const s = schedulePhases("2026-12-10", phases);
    expect(plannedProgress(s, "2026-12-09")).toBe(0);
    expect(plannedProgress(s, "2026-12-10")).toBe(20);
    expect(plannedProgress(s, "2026-12-11")).toBe(40);
    expect(plannedProgress(s, "2026-12-13")).toBe(80);
    expect(plannedProgress(s, "2026-12-14")).toBe(100);
    expect(plannedProgress(s, "2027-01-01")).toBe(100);
  });
  it("series: actual follows the logs and stops at today", () => {
    const s = schedulePhases("2026-12-10", phases);
    const ser = progressSeries({ phases: s, logs: [{ log_date: "2026-12-10", progress_pct: 18 }, { log_date: "2026-12-11", progress_pct: 42 }], start: "2026-12-10", end: "2026-12-14", today: "2026-12-12" });
    expect(ser[0]).toMatchObject({ date: "2026-12-09", planned: 0, actual: 0 });
    expect(ser.find((p) => p.date === "2026-12-11")).toMatchObject({ planned: 40, actual: 42 });
    expect(ser.find((p) => p.date === "2026-12-12")?.actual).toBe(42);   // ยังไม่มีรายงานวันนี้ → คงค่าล่าสุด
    expect(ser.find((p) => p.date === "2026-12-13")?.actual).toBeNull(); // อนาคต
    expect(ser[ser.length - 1].planned).toBe(100);
  });
  it("missing daily logs: yesterday and earlier, today only after the reminder hour", () => {
    const base = { start: "2026-12-10", today: "2026-12-12", reminderHour: 17, logDates: ["2026-12-10"] };
    expect(missingLogDates({ ...base, hourNow: 9 })).toEqual(["2026-12-11"]);
    expect(missingLogDates({ ...base, hourNow: 17 })).toEqual(["2026-12-11", "2026-12-12"]);
    expect(missingLogDates({ ...base, hourNow: 17, logDates: ["2026-12-10", "2026-12-11", "2026-12-12"] })).toEqual([]);
    expect(missingLogDates({ ...base, start: null, hourNow: 20 })).toEqual([]);
    expect(missingLogDates({ ...base, start: "2026-12-20", hourNow: 20 })).toEqual([]);
  });
});

describe("contact masking before the contract", () => {
  it("masks phone numbers, emails, links, LINE ids and handles", () => {
    for (const s of ["โทร 081-234-5678 นะครับ", "call +66 81 234 5678", "0812345678", "mail me a.b@example.com", "ดูที่ https://example.com/x", "www.foo.co.th", "ไลน์ไอดี: somchai99", "line id : abc_def", "@somchai_99", "Instagram: foo.bar"]) {
      const r = maskContacts(s);
      expect(r.masked, s).toBe(true);
      expect(r.text, s).toContain("••••");
    }
  });
  it("leaves normal text, prices and dates alone", () => {
    for (const s of ["ปูกระเบื้อง 12 ตร.ม. ราคา 15,000 บาท", "นัดวันที่ 12/12/2569 เวลา 10:00", "ห้อง 3 ชั้น 2 กว้าง 4.5 เมตร", "ขอเลื่อนเป็นวันพุธ"]) expect(maskContacts(s)).toEqual({ text: s, masked: false });
  });
  it("applies only until the contract is signed", () => {
    for (const s of ["requested", "matched", "survey", "quoted"]) expect(contactsHidden(s)).toBe(true);
    for (const s of ["awaiting_deposit", "in_progress", "warranty"]) expect(contactsHidden(s)).toBe(false);
  });
});

describe("acceptance follow-up, ratings and inspection outcome", () => {
  const DAY = 86_400_000, t0 = Date.UTC(2026, 11, 1);
  it("silent customer: remind at day 3 and 5, escalate at day 7", () => {
    expect(silentStage(t0, t0 + 2 * DAY)).toBe("none");
    expect(silentStage(t0, t0 + 3 * DAY)).toBe("remind1");
    expect(silentStage(t0, t0 + 4.9 * DAY)).toBe("remind1");
    expect(silentStage(t0, t0 + 5 * DAY)).toBe("remind2");
    expect(silentStage(t0, t0 + 7 * DAY)).toBe("escalate");
    expect(silentStage(t0, t0 + 14 * DAY)).toBe("escalate");
    expect(silentStage(t0, t0 + 7 * DAY, 14)).toBe("remind1"); // ตั้งเป็น 14 วัน: เตือน 6 และ 10 ตัดสิน 14
    expect(silentStage(t0, t0 + 10 * DAY, 14)).toBe("remind2");
  });
  it("ratings need every key as an integer 1-5", () => {
    expect(parseRatings({ punctual: 5, quality: 4, communication: 5, clean: 4, price: 4 })?.avg).toBe(4.4);
    expect(parseRatings({ punctual: 5, quality: 4, communication: 5, clean: 4 })).toBeNull();
    expect(parseRatings({ punctual: 6, quality: 4, communication: 5, clean: 4, price: 4 })).toBeNull();
    expect(parseRatings({ punctual: 4.5, quality: 4, communication: 5, clean: 4, price: 4 })).toBeNull();
    expect(parseRatings(null)).toBeNull();
  });
  it("inspection outcome", () => {
    expect(inspectionOutcome([])).toBe("incomplete");
    expect(inspectionOutcome([{ status: "pass" }, { status: "pending" }])).toBe("incomplete");
    expect(inspectionOutcome([{ status: "pass" }, { status: "fail" }])).toBe("has_fail");
    expect(inspectionOutcome([{ status: "pass" }, { status: "waived" }])).toBe("passed");
  });
});
