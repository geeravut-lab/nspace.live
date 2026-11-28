import { describe, expect, it } from "vitest";
import { generateKey, hashKey, KEY_RE, parseBearer } from "@/lib/api/keys";
import { createLimiter, invoiceAmount, previousMonth, monthStart } from "@/lib/api/limits";
import { analyzeSchema, matchSchema, toEngineInput, unknownFlags } from "@/lib/api/schema";
import { cleanBrand, cleanOrigins, originAllowed, signEmbedSession, verifyEmbedSession } from "@/lib/api/embed";
import { runAnalyze, runMatch } from "@/lib/api/feng";

describe("api keys", () => {
  it("generates well-formed unique keys; only the hash is derivable", () => {
    const a = generateKey(), b = generateKey();
    expect(a.key).toMatch(KEY_RE);
    expect(a.key).not.toBe(b.key);
    expect(a.prefix).toBe(a.key.slice(0, 13));
    expect(a.hash).toBe(hashKey(a.key));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.key.slice(10));
  });
  it("parses only well-formed bearer headers", () => {
    const { key } = generateKey();
    expect(parseBearer(`Bearer ${key}`)).toBe(key);
    expect(parseBearer(`bearer ${key}`)).toBe(key);
    for (const bad of [null, "", key, `Basic ${key}`, "Bearer nsk_live_short", `Bearer ${key}x`, `Bearer ${key} extra`]) expect(parseBearer(bad as string | null)).toBeNull();
  });
});

describe("billing and limits", () => {
  it("charges base + overage beyond the included quota only", () => {
    expect(invoiceAmount({ calls: 800, included: 1000, baseFee: 5000, overagePrice: 2 })).toEqual({ overageCalls: 0, amount: 5000 });
    expect(invoiceAmount({ calls: 1500, included: 1000, baseFee: 5000, overagePrice: 2.5 })).toEqual({ overageCalls: 500, amount: 6250 });
    expect(invoiceAmount({ calls: 10, included: 0, baseFee: 0, overagePrice: 0.3333 }).amount).toBe(3.33);
  });
  it("fixed-window limiter counts per key and resets", () => {
    const l = createLimiter(1000);
    expect(l.hit("k", 2, 0).ok).toBe(true);
    expect(l.hit("k", 2, 10).ok).toBe(true);
    expect(l.hit("k", 2, 20).ok).toBe(false);
    expect(l.hit("other", 2, 20).ok).toBe(true);
    expect(l.hit("k", 2, 1001).ok).toBe(true);
  });
  it("previous month is the first of last month in Bangkok time", () => {
    expect(previousMonth(Date.UTC(2026, 11, 15))).toBe("2026-11-01");
    expect(previousMonth(Date.UTC(2027, 0, 1, 10))).toBe("2026-12-01");
    expect(previousMonth(Date.UTC(2026, 11, 31, 18))).toBe("2026-12-01"); // 1 ม.ค. 01:00 เวลาไทย → ธ.ค.
    expect(monthStart("2026-11")).toBe("2026-11-01");
  });
});

describe("request schemas", () => {
  const ok = { property: { type: "detached_house", facing_deg: 135, build_year: 2018, land_shape: "square", flags: ["BACK_SUPPORT"] }, owner: { birth_date: "1985-07-14", gender: "female" } };
  it("accepts a valid analyze request and rejects unknown fields/values", () => {
    expect(analyzeSchema.safeParse(ok).success).toBe(true);
    expect(analyzeSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(analyzeSchema.safeParse({ property: { ...ok.property, type: "castle" } }).success).toBe(false);
    expect(analyzeSchema.safeParse({ property: { ...ok.property, facing_deg: 400 } }).success).toBe(false);
    expect(analyzeSchema.safeParse({ ...ok, owner: { birth_date: "2999-01-01", gender: "female" } }).success).toBe(false);
    expect(analyzeSchema.safeParse({ ...ok, owner: { birth_date: "1985-02-30", gender: "male" } }).success).toBe(false);
  });
  it("reports unknown flag ids instead of ignoring them", () => {
    const p = analyzeSchema.parse({ property: { type: "condo", flags: ["BACK_SUPPORT", "NOPE_FLAG"], flags_remedied: ["ALSO_NOPE"] } });
    expect(unknownFlags(p.property)).toEqual(["NOPE_FLAG", "ALSO_NOPE"]);
  });
  it("limits household size", () => {
    const m = { property: ok.property, buyer: ok.owner, household: Array.from({ length: 9 }, () => ok.owner) };
    expect(matchSchema.safeParse(m).success).toBe(false);
    expect(matchSchema.safeParse({ ...m, household: m.household.slice(0, 8) }).success).toBe(true);
  });
  it("maps to the engine input without losing fields", () => {
    const p = analyzeSchema.parse(ok);
    expect(toEngineInput(p.property, p.owner)).toMatchObject({ propertyType: "detached_house", facingDeg: 135, buildYear: 2018, landShape: "square", owner: { birthDate: "1985-07-14", gender: "female" } });
  });
});

describe("engine through the API runners", () => {
  const base = { property: { type: "detached_house" as const, facing_deg: 135, build_year: 2018, land_shape: "square" as const, flags: ["BACK_SUPPORT"] } };
  it("returns feng-shui-result.v1 with the nspace provider", () => {
    const r = runAnalyze(analyzeSchema.parse(base));
    expect(r.schema).toBe("feng-shui-result.v1");
    expect(r.provider).toBe("nspace");
    expect(r.score).toBeGreaterThanOrEqual(0); expect(r.score).toBeLessThanOrEqual(100);
    expect(r.owner).toBeUndefined();
  });
  it("adds a personal block when an owner is given", () => {
    const r = runAnalyze(analyzeSchema.parse({ ...base, owner: { birth_date: "1985-07-14", gender: "female" } }));
    expect(r.owner?.kua).toBeGreaterThan(0);
  });
  it("rejects unknown flags with a typed problem", () => {
    expect(() => runAnalyze(analyzeSchema.parse({ property: { type: "condo", flags: ["XXX"] } }))).toThrowError(/not recognised/);
  });
  it("match summarises buyer and household", () => {
    const m = runMatch(matchSchema.parse({ ...base, buyer: { birth_date: "1985-07-14", gender: "female" }, household: [{ label: "spouse", birth_date: "1983-02-02", gender: "male" }] }));
    expect(m.household).toHaveLength(1);
    expect(m.summary.people).toBe(2);
    expect(m.summary.lowest).toBeLessThanOrEqual(m.summary.average);
  });
});

describe("embed helpers", () => {
  const PID = "11111111-2222-3333-4444-555555555555"; const NOW = 1_800_000_000_000;
  it("signs and verifies sessions; rejects tampering and expiry", () => {
    process.env.PII_ENC_KEY = "unit-test-secret-key-for-hmac";
    const t = signEmbedSession(PID, 60, NOW);
    expect(verifyEmbedSession(t, NOW + 30_000)).toBe(PID);
    expect(verifyEmbedSession(t, NOW + 120_000)).toBeNull();
    expect(verifyEmbedSession(t.replace(PID, PID.replace("1", "2")), NOW)).toBeNull();
    expect(verifyEmbedSession(t.slice(0, -1) + "0", NOW)).toBeNull();
    expect(verifyEmbedSession("garbage")).toBeNull();
  });
  it("allows only registered https origins", () => {
    const allowed = ["https://partner.example.com"];
    expect(originAllowed("https://partner.example.com/page?x=1", allowed)).toBe(true);
    for (const bad of [null, "", "http://partner.example.com/", "https://evil.example.com/", "https://partner.example.com.evil.io/", "https://partner.example.com:8443/", "not a url"]) expect(originAllowed(bad, allowed), String(bad)).toBe(false);
  });
  it("cleans origins and brand", () => {
    expect(cleanOrigins("https://a.com/x, https://b.com\nhttps://a.com")).toEqual({ ok: true, origins: ["https://a.com", "https://b.com"] });
    for (const bad of ["http://a.com", "https://localhost", "https://127.0.0.1", "https://u:p@a.com", "javascript:alert(1)"]) expect(cleanOrigins(bad).ok, bad).toBe(false);
    expect(cleanBrand({ name: "<b>Acme</b>", color: "red", logo_url: "http://x/y.png", powered_by: false })).toEqual({ name: "bAcme/b", powered_by: false });
    expect(cleanBrand({ color: "#0A1b2C", logo_url: "https://cdn.example.com/l.png" })).toMatchObject({ color: "#0A1b2C", logo_url: "https://cdn.example.com/l.png", powered_by: true });
  });
});
