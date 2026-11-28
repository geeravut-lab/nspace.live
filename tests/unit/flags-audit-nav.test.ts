import { describe, expect, it } from "vitest";
import { FEATURE_FLAGS, parseFlags, withFlag } from "@/lib/flags/flags";
import { cleanDetail, isAuditAction } from "@/lib/audit/audit";
import { activeKey, NAV, parentOf, primaryItems, visibleNav } from "@/config/nav";
import { en, th, errorText } from "@/lib/i18n/dict";

describe("feature flags", () => {
  it("missing or unreadable = on", () => {
    const s = parseFlags(null);
    expect(FEATURE_FLAGS.every((f) => s[f])).toBe(true);
    expect(parseFlags({ ai_chat: "nope" }).ai_chat).toBe(true);
  });
  it("stores only off flags and drops unknown keys", () => {
    expect(withFlag({ junk: false }, "listing_by_owner", false)).toEqual({ listing_by_owner: false });
    expect(withFlag({ listing_by_owner: false }, "listing_by_owner", true)).toEqual({});
  });
});

describe("audit helpers", () => {
  it("validates dotted action names", () => {
    expect(isAuditAction("brand.names")).toBe(true);
    expect(isAuditAction("settings.feature_flag")).toBe(true);
    expect(isAuditAction("Brand")).toBe(false);
    expect(isAuditAction("nodot")).toBe(false);
  });
  it("drops personal-data keys and caps sizes", () => {
    const d = cleanDetail({ flag: "ai_chat", on: true, email: "a@b.c", phone: "081", display_name: "x", token: "t", long: "y".repeat(500) });
    expect(d).toEqual({ flag: "ai_chat", on: true, long: "y".repeat(120) });
  });
});

describe("navigation", () => {
  it("bottom bar has exactly 4 primary items", () => {
    expect(primaryItems(NAV).map((i) => i.key)).toEqual(["home", "search", "match", "saved"]);
  });
  it("hides admin menus for non-admins", () => {
    expect(visibleNav({ isAdmin: false }).some((i) => i.adminOnly)).toBe(false);
    expect(visibleNav({ isAdmin: true }).some((i) => i.key === "admin-flags")).toBe(true);
  });
  it("picks the longest matching item", () => {
    const items = visibleNav({ isAdmin: true });
    expect(activeKey("/", items)).toBe("home");
    expect(activeKey("/admin/branding", items)).toBe("admin-branding");
    expect(activeKey("/owner/new", items)).toBe("owner-new");
    expect(activeKey("/owner/abc", items)).toBe("owner");
    expect(activeKey("/unknown", items)).toBeNull();
  });
  it("finds parent pages for back links", () => {
    expect(parentOf("/admin/flags")?.href).toBe("/admin");
    expect(parentOf("/install")?.href).toBe("/");
    expect(parentOf("/")).toBeNull();
  });
});

describe("i18n", () => {
  it("both languages have identical keys and non-empty values", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(th).sort());
    for (const v of [...Object.values(th), ...Object.values(en)]) expect(v.trim().length).toBeGreaterThan(0);
  });
  it("maps error codes to sentences", () => {
    expect(errorText("err_not_admin", th)).toBe(th.err_not_admin);
    expect(errorText("weird", en)).toBe(en.err_unknown);
  });
});
