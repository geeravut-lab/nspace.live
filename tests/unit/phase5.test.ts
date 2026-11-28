import { describe, expect, it } from "vitest";
import { buildLineMessage, appOpenUrl } from "@/lib/line/flex";
import { lineSignature, verifyLineSignature, newLinkCode, parseLinkCode, hashLinkCode } from "@/lib/line/signature";
import { deliverQueued, type DeliverDeps, type QueueRow, type PushResult } from "@/lib/line/deliver";
import { clip, noticeBody, parseNoticeBody, safeHref } from "@/lib/notify/notice";
import { bangkokDate, bangkokHour, describeTick, dropPct, freshnessStage, leadStale, parseRules, ruleEnabled, ruleNumber, viewingReminderDue, wishMatches } from "@/lib/automation/rules";

describe("notice helpers", () => {
  it("safeHref allows only in-app paths", () => {
    expect(safeHref("/p/abc?x=1")).toBe("/p/abc?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "javascript:alert(1)", "p/abc", "/p/<x>", null, undefined, ""]) expect(safeHref(bad as string), String(bad)).toBeNull();
  });
  it("body rows round-trip, and sentences with colons are not mistaken for labels", () => {
    const b = noticeBody("สรุปสั้น", [["ทรัพย์", "บ้านสวย"], ["วันที่", "1 ม.ค."]]);
    expect(parseNoticeBody(b)).toEqual({ summary: "สรุปสั้น", rows: [["ทรัพย์", "บ้านสวย"], ["วันที่", "1 ม.ค."]] });
    expect(parseNoticeBody("นี่คือประโยคยาวมากที่มีเครื่องหมาย: อยู่ท้าย ๆ ของข้อความ").rows).toEqual([]);
    expect(clip("abcdef", 4)).toBe("abc…");
  });
});

describe("LINE flex card", () => {
  const base = { base: "https://nspace.live", appName: "NSpace.live", openLabel: "เปิดแอป" };
  it("builds themed bubble with altText carrying the details", () => {
    const m = buildLineMessage({ title: "มีข้อความใหม่", body: noticeBody("", [["ทรัพย์", "บ้านสวนสวย"]]), href: "/messages/1", imageUrl: "https://img.example/x.webp" }, base);
    expect(m.type).toBe("flex");
    expect(m.altText).toContain("มีข้อความใหม่");
    expect(m.altText).toContain("บ้านสวนสวย");
    const c = JSON.stringify(m.contents);
    expect(c).toContain("#0F2A3F");
    expect(c).toContain("#0F5C4A");
    expect(c).toContain("#D4AF61");
    expect(c).toContain("openExternalBrowser=1");
    expect(c).toContain('"type":"image"');
  });
  it("clips long text, caps rows at 8 and refuses non-https images", () => {
    const rows = Array.from({ length: 12 }, (_, i) => [`ป้าย${i}`, "ก".repeat(300)] as [string, string]);
    const m = buildLineMessage({ title: "ห".repeat(300), body: noticeBody("ส".repeat(500), rows), href: "//evil.com", imageUrl: "http://insecure/x.jpg" }, base);
    expect(m.altText.length).toBeLessThanOrEqual(400);
    const bodyBox = (m.contents.body as { contents: unknown[] }).contents;
    expect(bodyBox.length).toBeLessThanOrEqual(3 + 8);
    expect(JSON.stringify(m.contents)).not.toContain("evil.com");
    expect(m.contents.hero).toBeUndefined();
    expect(appOpenUrl("https://nspace.live/", "/x")).toBe("https://nspace.live/x?openExternalBrowser=1");
  });
});

describe("webhook signature and link code", () => {
  it("verifies HMAC over the raw body in constant time", () => {
    const body = '{"events":[]}';
    const sig = lineSignature("secret", body);
    expect(verifyLineSignature("secret", body, sig)).toBe(true);
    expect(verifyLineSignature("secret", body + " ", sig)).toBe(false);
    expect(verifyLineSignature("other", body, sig)).toBe(false);
    expect(verifyLineSignature("secret", body, null)).toBe(false);
    expect(verifyLineSignature("", body, sig)).toBe(false);
    expect(verifyLineSignature("secret", body, sig.slice(0, -2))).toBe(false);
  });
  it("codes: 8 unambiguous chars, parse tolerant, hash stable", () => {
    for (let i = 0; i < 50; i++) expect(newLinkCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    expect(parseLinkCode(" abcd2345 ")).toBe("ABCD2345");
    expect(parseLinkCode("link abcd2345")).toBe("ABCD2345");
    for (const bad of ["ABCD234", "ABCD23456", "ABCD0234", "สวัสดี", "ABCD 2345", ""]) expect(parseLinkCode(bad), bad).toBeNull();
    expect(hashLinkCode("abcd2345", "k")).toBe(hashLinkCode("ABCD2345", "k"));
    expect(hashLinkCode("ABCD2345", "k")).not.toBe(hashLinkCode("ABCD2345", "k2"));
  });
});

type Upd = { id: string; patch: Record<string, unknown> };
function deps(over: Partial<DeliverDeps> & { rows?: QueueRow[]; pushes?: PushResult[]; linked?: boolean; used?: number; cap?: number; reserve?: number } = {}) {
  const updates: Upd[] = [];
  const halts: { until: number; reason: string }[] = [];
  const logs: string[] = [];
  const pushed: string[] = [];
  const queue = [...(over.pushes ?? [])];
  const d: DeliverDeps = {
    now: () => 1_000_000, hasToken: () => true,
    settings: async () => ({ cap: over.cap ?? 100, reserve: over.reserve ?? 10, haltedUntil: null }),
    sentThisMonth: async () => over.used ?? 0,
    fetchDue: async () => over.rows ?? [],
    lineUserId: async () => (over.linked === false ? null : "Uline"),
    push: async (r) => { pushed.push(r.id); return queue.shift() ?? { status: 200 }; },
    update: async (id, patch) => { updates.push({ id, patch }); },
    halt: async (until, reason) => { halts.push({ until, reason }); },
    log: async (e) => { logs.push(e); },
    ...over,
  };
  return { d, updates, halts, logs, pushed };
}
const row = (id: string, urgent = false, attempts = 0): QueueRow => ({ id, user_id: "u" + id, urgent, attempts });

describe("deliverQueued (every row of the error table)", () => {
  it("no token → stop; halted → stop", async () => {
    expect((await deliverQueued(deps({ hasToken: () => false }).d)).stopped).toBe("no_token");
    expect((await deliverQueued(deps({ settings: async () => ({ cap: 10, reserve: 1, haltedUntil: 2_000_000 }) }).d)).stopped).toBe("halted");
    expect((await deliverQueued(deps({ settings: async () => ({ cap: 10, reserve: 1, haltedUntil: 500 }), rows: [] }).d)).stopped).toBeNull();
  });
  it("200 and 409 are both 'sent'", async () => {
    const x = deps({ rows: [row("a"), row("b")], pushes: [{ status: 200 }, { status: 409 }] });
    const s = await deliverQueued(x.d);
    expect(s.sent).toBe(2);
    expect(x.updates.every((u) => u.patch.status === "sent")).toBe(true);
  });
  it("401/403 halt the whole system for 6h and stop the round", async () => {
    const x = deps({ rows: [row("a"), row("b")], pushes: [{ status: 401 }] });
    const s = await deliverQueued(x.d);
    expect(s.stopped).toBe("auth");
    expect(x.halts).toHaveLength(1);
    expect(x.halts[0].until).toBe(1_000_000 + 6 * 3600_000);
    expect(x.pushed).toEqual(["a"]);
  });
  it("400 → blocked, never retried", async () => {
    const x = deps({ rows: [row("a")], pushes: [{ status: 400 }] });
    expect((await deliverQueued(x.d)).blocked).toBe(1);
    expect(x.updates[0].patch.status).toBe("blocked");
  });
  it("429 monthly stops the round; other 429/5xx/network retry up to 3 times", async () => {
    const m = deps({ rows: [row("a"), row("b")], pushes: [{ status: 429, error: "You have reached your monthly limit" }] });
    const sm = await deliverQueued(m.d);
    expect(sm.stopped).toBe("monthly_quota");
    expect(m.pushed).toEqual(["a"]);
    const r = deps({ rows: [row("a", false, 0), row("b", false, 1), row("c", false, 2)], pushes: [{ status: 503 }, { status: 429 }, { status: 0, error: "network" }] });
    const sr = await deliverQueued(r.d);
    expect(sr).toMatchObject({ retrying: 2, failed: 1 });
    expect(r.updates.map((u) => u.patch.status)).toEqual(["queued", "queued", "failed"]);
  });
  it("unlinked users are skipped; urgent ignores the reserve", async () => {
    expect((await deliverQueued(deps({ rows: [row("a")], linked: false }).d)).skipped).toBe(1);
    const lim = deps({ rows: [row("a", false), row("b", true)], used: 95, cap: 100, reserve: 10 });
    expect((await deliverQueued(lim.d)).stopped).toBe("quota"); // 95 ≥ 100−10 สำหรับข้อความทั่วไป
    const urgent = deps({ rows: [row("b", true)], used: 95, cap: 100, reserve: 10 });
    expect((await deliverQueued(urgent.d)).sent).toBe(1);
    const atCap = deps({ rows: [row("b", true)], used: 100, cap: 100, reserve: 10 });
    expect((await deliverQueued(atCap.d)).stopped).toBe("quota");
  });
});

describe("automation rules", () => {
  it("missing rows mean enabled; bad numbers fall back", () => {
    const rules = parseRules([{ key: "a", enabled: false, params: { n: 5, bad: "x", neg: -1, big: 99999 } }, { key: "b", enabled: true, params: [] }, { nokey: 1 }, null]);
    expect(ruleEnabled(rules, "a")).toBe(false);
    expect(ruleEnabled(rules, "missing")).toBe(true);
    expect(ruleNumber(rules, "a", "n", 9)).toBe(5);
    for (const p of ["bad", "neg", "big", "nope"]) expect(ruleNumber(rules, "a", p, 7), p).toBe(7);
    expect(ruleNumber(rules, "b", "x", 3)).toBe(3);
    expect(parseRules("junk").size).toBe(0);
  });
  it("Bangkok time", () => {
    const t = Date.parse("2026-12-01T18:30:00Z"); // 01:30 วันถัดไปในไทย
    expect(bangkokHour(t)).toBe(1);
    expect(bangkokDate(t)).toBe("2026-12-02");
  });
  it("freshness: remind then expire; falls back to publish date", () => {
    const now = Date.parse("2026-12-01T00:00:00Z");
    const ago = (d: number) => new Date(now - d * 86_400_000).toISOString();
    const f = (c: number | null, p: number | null) => freshnessStage({ now, lastConfirmedAt: c == null ? null : ago(c), publishedAt: p == null ? null : ago(p), remindDays: 75, expireDays: 120 });
    expect(f(10, 200)).toBe("fresh");
    expect(f(75, null)).toBe("remind");
    expect(f(119, null)).toBe("remind");
    expect(f(120, null)).toBe("expire");
    expect(f(null, 130)).toBe("expire");
    expect(f(null, null)).toBe("fresh");
  });
  it("viewing reminder window, price drop, stale lead", () => {
    const now = Date.parse("2026-12-01T00:00:00Z");
    expect(viewingReminderDue(now, "2026-12-01T10:00:00Z", 24)).toBe(true);
    expect(viewingReminderDue(now, "2026-12-03T10:00:00Z", 24)).toBe(false);
    expect(viewingReminderDue(now, "2026-11-30T10:00:00Z", 24)).toBe(false);
    expect(dropPct(100, 95)).toBeCloseTo(5);
    expect(dropPct(100, 105)).toBe(0);
    expect(dropPct(0, 5)).toBe(0);
    expect(leadStale(now, "2026-11-27T00:00:00Z", 3)).toBe(true);
    expect(leadStale(now, "2026-11-30T00:00:00Z", 3)).toBe(false);
  });
  it("wish matching on province, type, bedrooms, mode and budget", () => {
    const wish = { mode: "buy" as const, provinces: ["nonthaburi"], property_types: ["house", "condo"], max_price_thb: 5_000_000, min_bedrooms: 2 };
    const l = { province: "nonthaburi", property_type: "house", bedrooms: 3, offers: [{ offer_type: "sale", price_thb: 4_500_000 }] };
    expect(wishMatches(wish, l)).toBe(true);
    expect(wishMatches(wish, { ...l, province: "phuket" })).toBe(false);
    expect(wishMatches(wish, { ...l, property_type: "land" })).toBe(false);
    expect(wishMatches(wish, { ...l, bedrooms: 1 })).toBe(false);
    expect(wishMatches(wish, { ...l, offers: [{ offer_type: "sale", price_thb: 6_000_000 }] })).toBe(false);
    expect(wishMatches(wish, { ...l, offers: [{ offer_type: "rent", price_thb: 20_000 }] })).toBe(false);
    expect(wishMatches({ ...wish, mode: "rent", max_price_thb: 30_000 }, { ...l, offers: [{ offer_type: "rent", price_thb: 20_000 }] })).toBe(true);
    expect(wishMatches({ mode: "buy", provinces: [], property_types: [], max_price_thb: null, min_bedrooms: null }, l)).toBe(true);
  });
  it("describeTick reads like a person wrote it", () => {
    const lines = describeTick({ rules: { price_drop: 3, lead_stale: -1 }, line: { sent: 2, stopped: "quota" }, stoppedEarlyAt: "cleanup_old" }, { price_drop: "ราคาลด", lead_stale: "ลีดค้าง", cleanup_old: "ล้างข้อมูลเก่า" });
    expect(lines).toContain("ราคาลด: 3");
    expect(lines).toContain("ลีดค้าง: ปิดอยู่");
    expect(lines.some((l) => l.startsWith("LINE: ส่ง 2") && l.includes("quota"))).toBe(true);
    expect(lines.some((l) => l.includes("ล้างข้อมูลเก่า"))).toBe(true);
    expect(describeTick(null, {})).toEqual([]);
  });
});
