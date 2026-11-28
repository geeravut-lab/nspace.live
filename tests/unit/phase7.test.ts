import { describe, expect, it } from "vitest";
import { readAuditFilter, filterToParams, bangkokRange, csvCell, toCsv } from "@/lib/audit/query";
import { buildFunnel, cleanTag, parseAnalytics, retentionRate, SUPPLY_FUNNEL } from "@/lib/analytics/events";

describe("audit filter", () => {
  it("keeps only valid values", () => {
    const f = readAuditFilter({ from: "2026-12-01", to: "bad", actor: "not-a-uuid", role: "admin", group: "listing", action: "x y", before: "123" });
    expect(f).toEqual({ from: "2026-12-01", role: "admin", group: "listing", before: 123 });
  });
  it("rejects injection-shaped values", () => {
    expect(readAuditFilter({ group: "a'; drop", entity: "x%", role: "root" })).toEqual({});
  });
  it("round-trips to params and skips keys", () => {
    const p = filterToParams({ group: "user", before: 9 }, ["before"]);
    expect(p.toString()).toBe("group=user");
  });
  it("maps Bangkok days to UTC ranges", () => {
    const r = bangkokRange("2026-12-01", "2026-12-01");
    expect(r.gte).toBe("2026-11-30T17:00:00.000Z");
    expect(r.lt).toBe("2026-12-01T17:00:00.000Z");
  });
});

describe("csv", () => {
  it("quotes and neutralises formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=cmd|calc")).toBe("'=cmd|calc");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell(null)).toBe("");
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });
  it("writes BOM, header and rows", () => {
    const c = toCsv([{ id: 1, action: "user.suspend" }], ["id", "action"]);
    expect(c.startsWith("﻿id,action\r\n1,user.suspend")).toBe(true);
  });
});

describe("analytics helpers", () => {
  it("builds a funnel without dividing by zero", () => {
    const f = buildFunnel(SUPPLY_FUNNEL, { signup: 10, listing_created: 5, listing_submitted: 0, listing_published: 3 });
    expect(f.map((s) => s.users)).toEqual([10, 5, 0, 3]);
    expect(f[1].pctOfPrev).toBe(50);
    expect(f[3].pctOfPrev).toBeNull(); // ขั้นก่อนหน้า 0
    expect(buildFunnel(SUPPLY_FUNNEL, {})[0].pctOfFirst).toBeNull();
  });
  it("later steps may exceed earlier ones and are shown truthfully", () => {
    const f = buildFunnel(["signup", "offer_made"], { signup: 2, offer_made: 4 });
    expect(f[1].pctOfPrev).toBe(200);
  });
  it("retention rate handles empty cohorts", () => {
    expect(retentionRate(0, 0)).toBeNull();
    expect(retentionRate(8, 2)).toBe(25);
  });
  it("parses malformed analytics to zeros", () => {
    const a = parseAnalytics({ dau: "x", daily: [{ day: 1 }, { day: "2026-12-01", n: 3 }], events: "no", retention: null });
    expect(a.dau).toBe(0);
    expect(a.daily).toEqual([{ day: "2026-12-01", n: 3 }]);
    expect(a.events).toEqual([]);
    expect(a.retention.cohort).toBe(0);
    expect(parseAnalytics(undefined).days).toBe(30);
  });
  it("cleans tags", () => {
    expect(cleanTag("Sale_1")).toBe("sale_1");
    expect(cleanTag("a b")).toBeNull();
    expect(cleanTag("x".repeat(41))).toBeNull();
  });
});
