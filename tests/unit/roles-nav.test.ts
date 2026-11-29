import { describe, expect, it } from "vitest";
import { visibleNav } from "@/config/nav";
import { effectiveRole, isSelfRole, parseRoleChoice, SELF_ROLES } from "@/lib/auth/roles";

const keys = (role: Parameters<typeof visibleNav>[0]["role"]) => visibleNav({ isAdmin: false, role }).map((i) => i.key);

describe("roles", () => {
  it("investor is self-selectable; agent/expert/staff are not", () => {
    expect([...SELF_ROLES]).toEqual(["customer", "owner", "investor"]);
    for (const r of ["agent", "expert", "staff", "admin"]) expect(isSelfRole(r)).toBe(false);
    expect(parseRoleChoice(["investor", "owner"], "investor")).toEqual({ roles: ["investor", "owner"], active: "investor" });
    expect(parseRoleChoice(["investor", "expert"], undefined)).toBeNull();
  });
  it("effectiveRole follows the active role, else the first held, else customer", () => {
    expect(effectiveRole(["customer", "owner"], "owner")).toBe("owner");
    expect(effectiveRole(["customer", "owner"], "agent")).toBe("customer");
    expect(effectiveRole(["expert"], null)).toBe("expert");
    expect(effectiveRole([], null)).toBe("customer");
  });
});

describe("menu by active role", () => {
  it("owner/agent see listing tools but not 'my offers'", () => {
    for (const r of ["owner", "agent"] as const) {
      expect(keys(r)).toEqual(expect.arrayContaining(["owner", "owner-new", "owner-leads", "owner-reverse", "owner-income", "contracts"]));
      expect(keys(r)).not.toContain("offers");
      expect(keys(r)).not.toContain("expert-me");
    }
  });
  it("customer/investor see offers + contracts, no listing tools", () => {
    for (const r of ["customer", "investor"] as const) {
      expect(keys(r)).toEqual(expect.arrayContaining(["offers", "contracts", "viewings"]));
      expect(keys(r).some((k) => k.startsWith("owner"))).toBe(false);
    }
  });
  it("expert sees the expert desk only", () => {
    expect(keys("expert")).toContain("expert-me");
    expect(keys("expert")).not.toContain("offers");
    expect(keys("expert").some((k) => k.startsWith("owner"))).toBe(false);
  });
  it("guests (null) see no role-only items; undefined = no filtering; admin items unaffected by role", () => {
    expect(keys(null)).not.toContain("offers");
    expect(keys(null)).not.toContain("owner-leads");
    expect(keys(undefined)).toContain("owner-leads");
    expect(visibleNav({ isAdmin: true, role: "customer" }).some((i) => i.key === "admin-flags")).toBe(true);
  });
});
