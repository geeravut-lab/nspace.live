import { describe, expect, it } from "vitest";
import { needsRoleSetup, parseRoleChoice } from "@/lib/auth/roles";
import { isEmail, passwordProblem } from "@/lib/auth/password";
import { inAppBrowser, oauthReason, safeNext } from "@/lib/auth/redirect";
import { authorizeUrl, isSyntheticSsoEmail, parseExchangePayload, syntheticEmail, validTicket } from "@/lib/sso/aivora";
import { authMethods } from "@/lib/auth/profile-methods";

describe("role choice", () => {
  it("accepts only self-selectable roles", () => {
    expect(parseRoleChoice(["customer"], undefined)).toEqual({ roles: ["customer"], active: "customer" });
    expect(parseRoleChoice(["owner", "customer"], "owner")).toEqual({ roles: ["customer", "owner"], active: "owner" });
  });
  it("rejects privileged, empty, duplicate and mismatched choices", () => {
    expect(parseRoleChoice(["admin"], undefined)).toBeNull();
    expect(parseRoleChoice(["customer", "agent"], undefined)).toBeNull();
    expect(parseRoleChoice(["staff"], "staff")).toBeNull();
    expect(parseRoleChoice([], undefined)).toBeNull();
    expect(parseRoleChoice(["customer", "customer"], undefined)).toEqual({ roles: ["customer"], active: "customer" });
    expect(parseRoleChoice(["customer"], "owner")).toBeNull();
    expect(parseRoleChoice("customer", undefined)).toBeNull();
  });
  it("detects accounts that still need a role", () => {
    expect(needsRoleSetup([])).toBe(true);
    expect(needsRoleSetup(null)).toBe(true);
    expect(needsRoleSetup(["customer"])).toBe(false);
  });
});

describe("password rules", () => {
  it("checks in order", () => {
    expect(passwordProblem({ next: "short", confirm: "short", requireCurrent: false })).toBe("err_weak_password");
    expect(passwordProblem({ next: "longenough1", confirm: "different1", requireCurrent: false })).toBe("err_password_mismatch");
    expect(passwordProblem({ next: "longenough1", confirm: "longenough1", requireCurrent: false })).toBeNull();
    expect(passwordProblem({ current: "", next: "longenough1", confirm: "longenough1", requireCurrent: true })).toBe("err_password_current_empty");
    expect(passwordProblem({ current: "longenough1", next: "longenough1", confirm: "longenough1", requireCurrent: true })).toBe("err_password_same");
    expect(passwordProblem({ next: "x".repeat(73), confirm: "x".repeat(73), requireCurrent: false })).toBe("err_password_too_long");
  });
  it("validates emails", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("a b@c.d")).toBe(false);
    expect(isEmail("nope")).toBe(false);
  });
});

describe("redirect safety and login diagnostics", () => {
  it("allows only internal paths", () => {
    expect(safeNext("/account")).toBe("/account");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("/ok\r\nSet-Cookie: x")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
  it("detects in-app browsers that Google blocks", () => {
    expect(inAppBrowser("Mozilla/5.0 (iPhone) AppleWebKit Mobile/15E148 Safari Line/13.4.0")).toBe("line");
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) FBAN/FB4A;FBAV/450")).toBe("other");
    expect(inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Version/17.0 Mobile Safari/604.1")).toBeNull();
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/120 Mobile Safari/537.36")).toBeNull();
  });
  it("maps provider errors to safe reason codes", () => {
    expect(oauthReason({ code: "flow_state_not_found" })).toBe("no_verifier");
    expect(oauthReason({ message: "PKCE code verifier not found in storage" })).toBe("no_verifier");
    expect(oauthReason({ code: "otp_expired" })).toBe("expired");
    expect(oauthReason({ code: "Some Weird<Code>!" })).toMatch(/^[a-z0-9_]+$/);
  });
});

describe("Aivora SSO helpers", () => {
  const good = { user: { id: "U123", display_name: "สมชาย", avatar_url: "https://x/y.png", email: null, roles: ["admin"] }, app_slug: "nspace", firebase: null };
  it("accepts null display_name/email/avatar_url and firebase:null (LINE users have no email)", () => {
    const p = parseExchangePayload({ ...good, user: { id: "U1", display_name: null, avatar_url: null, email: null } });
    expect(p?.user).toEqual({ id: "U1", displayName: null, avatarUrl: null, email: null });
    expect(parseExchangePayload(good)?.user.displayName).toBe("สมชาย");
  });
  it("requires a non-empty string id and a slug", () => {
    expect(parseExchangePayload({ ...good, user: { ...good.user, id: "" } })).toBeNull();
    expect(parseExchangePayload({ ...good, user: { ...good.user, id: 42 } })).toBeNull();
    expect(parseExchangePayload({ ...good, app_slug: undefined })).toBeNull();
    expect(parseExchangePayload(null)).toBeNull();
    expect(parseExchangePayload({ ...good, user: { ...good.user, email: 5 } })).toBeNull();
  });
  it("never trusts hub roles, only https avatars", () => {
    const p = parseExchangePayload({ ...good, user: { ...good.user, avatar_url: "javascript:alert(1)" } });
    expect(p?.user.avatarUrl).toBeNull();
    expect(JSON.stringify(p)).not.toContain("admin");
  });
  it("uses a stable synthetic email, never the hub email", () => {
    const a = syntheticEmail("U123");
    expect(a).toBe(syntheticEmail("U123"));
    expect(a).not.toBe(syntheticEmail("U124"));
    expect(isSyntheticSsoEmail(a)).toBe(true);
    expect(isSyntheticSsoEmail("someone@gmail.com")).toBe(false);
  });
  it("validates tickets and builds the authorize URL", () => {
    expect(validTicket("abc123XYZ_-.~")).toBe(true);
    expect(validTicket("short")).toBe(false);
    expect(validTicket("has space inside!")).toBe(false);
    expect(validTicket("x".repeat(3000))).toBe(false);
    expect(authorizeUrl("https://hub.example/", "nspace", "https://nspace.live/")).toBe(
      "https://hub.example/sso/authorize?app=nspace&return=https%3A%2F%2Fnspace.live%2Fsso%2Fcallback",
    );
  });
});

describe("auth methods", () => {
  it("SSO accounts have no NSpace password", () => {
    expect(authMethods({ app_metadata: { sso_provider: "aivora" }, identities: [{ provider: "email" }] })).toEqual(["aivora"]);
  });
  it("google-only vs email accounts", () => {
    expect(authMethods({ identities: [{ provider: "google" }] })).toEqual(["google"]);
    expect(authMethods({ identities: [{ provider: "email" }, { provider: "google" }] })).toEqual(["email", "google"]);
  });
});
