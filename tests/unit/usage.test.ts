import { describe, expect, it } from "vitest";
import { NAV } from "@/config/nav";
import { BOT_UA, NAV_KEYS, TOOL_KEYS, cleanKey, isBot, isNavKey, isToolKey, priceBand } from "@/lib/usage/keys";
import { parseDays, parseDir, toCsv } from "@/lib/usage/report";
import { thP11 } from "@/lib/i18n/dict-p11";

describe("usage keys", () => {
  it("nav keys come from the menu config and exclude admin-only items", () => {
    expect(NAV_KEYS).toContain("search");
    expect(NAV_KEYS).toContain("owner-leads");
    expect(NAV_KEYS.some((k) => k.startsWith("admin"))).toBe(false);
    expect(NAV.filter((i) => i.adminOnly).every((i) => !isNavKey(i.key))).toBe(true);
    expect(isNavKey("nope")).toBe(false);
    expect(isNavKey(42)).toBe(false);
  });
  it("only allow-listed tool keys are accepted and every one has a label", () => {
    expect(isToolKey("calc_mortgage")).toBe(true);
    expect(isToolKey("calc_mortgage; drop table")).toBe(false);
    for (const k of TOOL_KEYS) expect((thP11 as Record<string, string>)[`u11_tool_${k}`], k).toBeTruthy();
  });
  it("cleanKey keeps tags database-safe", () => {
    expect(cleanKey("pool_villa")).toBe("pool_villa");
    expect(cleanKey("Bad Key")).toBeNull();
    expect(cleanKey("x".repeat(41))).toBeNull();
    expect(cleanKey(null)).toBeNull();
  });
  it("price bands match the SQL function boundaries", () => {
    expect(priceBand("buy", 999_999)).toBe("b0");
    expect(priceBand("buy", 1_000_000)).toBe("b1");
    expect(priceBand("invest", 2_999_999)).toBe("b2");
    expect(priceBand("buy", 3_000_000)).toBe("b3");
    expect(priceBand(null, 9_999_999)).toBe("b4");
    expect(priceBand("buy", 10_000_000)).toBe("b5");
    expect(priceBand("rent", 9_999)).toBe("r0");
    expect(priceBand("rent", 20_000)).toBe("r2");
    expect(priceBand("rent", 80_000)).toBe("r4");
    expect(priceBand("buy", null)).toBe("any");
  });
  it("bots and empty user agents are not customers", () => {
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("HeadlessChrome/120")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36")).toBe(false);
    expect(BOT_UA.test("curl/8")).toBe(true);
  });
});

describe("report helpers", () => {
  it("parses sort direction and range defensively", () => {
    expect(parseDir("asc")).toBe("asc");
    expect(parseDir("desc")).toBe("desc");
    expect(parseDir("x")).toBe("desc");
    expect(parseDir(undefined)).toBe("desc");
    expect(parseDays("7")).toBe(7);
    expect(parseDays("365")).toBe(365);
    expect(parseDays("1000")).toBe(30);
    expect(parseDays("abc")).toBe(30);
  });
  it("CSV escapes quotes/commas and neutralises spreadsheet formulas", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'say "hi"'], ["=HYPERLINK(1)", -5], ["+1+1", "@cmd"]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x,y","say ""hi"""');
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("-5");
    expect(csv).toContain("'+1+1");
    expect(csv).toContain("'@cmd");
  });
});
