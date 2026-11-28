import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { profileSchema } from "@/lib/fengshui/profile-schema";
import { mapExternal, normalizeRoxy } from "@/lib/fengshui/provider-schema";
import { endpointProblem } from "@/lib/fengshui/endpoint";
import { hasFengShuiData, listingToInput } from "@/lib/fengshui/match-input";
import { analyze } from "@/lib/fengshui/engine";
import { LISTING_PATCH_OK } from "./helpers-fs";

const key = randomBytes(32);

describe("pii crypto", () => {
  it("round-trips and binds to AAD", () => {
    const blob = encryptPii('{"birth_date":"1985-06-01"}', "user-1", key);
    expect(blob.startsWith("v1.")).toBe(true);
    expect(blob).not.toContain("1985");
    expect(decryptPii(blob, "user-1", key)).toContain("1985-06-01");
    expect(() => decryptPii(blob, "user-2", key)).toThrow();
  });
  it("detects tampering and wrong key", () => {
    const blob = encryptPii("secret", "u", key);
    const parts = blob.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptPii(parts.join("."), "u", key)).toThrow();
    expect(() => decryptPii(blob, "u", randomBytes(32))).toThrow();
  });
  it("uses a fresh IV each time", () => {
    expect(encryptPii("x", "u", key)).not.toBe(encryptPii("x", "u", key));
  });
  it("refuses without a key", () => {
    expect(() => encryptPii("x", "u", null)).toThrow("err_pii_not_configured");
  });
});

describe("profile schema", () => {
  const ok = { birth_date: "1990-05-05", gender: "female", members: [{ nickname: "น้องบี", relation: "child", birth_date: "2015-01-01", gender: "male" }], purpose: "live" };
  it("accepts a valid profile", () => expect(profileSchema.safeParse(ok).success).toBe(true));
  it("rejects future/invalid dates, markup, extra keys, too many members", () => {
    expect(profileSchema.safeParse({ ...ok, birth_date: "2999-01-01" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, birth_date: "1850-01-01" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, birth_date: "1990-13-45" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, members: [{ ...ok.members[0], nickname: "<b>x" }] }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, members: Array(9).fill(ok.members[0]) }).success).toBe(false);
  });
});

describe("external provider contract", () => {
  it("maps a valid result and adds our disclaimer", () => {
    const r = mapExternal({ score: 83.4, aspects: { direction: 90 }, warnings: [{ th: "ระวัง <script>", en: "careful" }] }, "generic", "2026-11-28")!;
    expect(r.score).toBe(83);
    expect(r.grade).toBe("A");
    expect(r.warnings[0].th).not.toContain("<");
    expect(r.disclaimer.th).toContain("ความเชื่อ");
  });
  it("rejects out-of-range or malformed results", () => {
    expect(mapExternal({ score: 150 }, "generic", "2026-11-28")).toBeNull();
    expect(mapExternal({ score: "x" }, "generic", "2026-11-28")).toBeNull();
    expect(mapExternal(null, "generic", "2026-11-28")).toBeNull();
    expect(mapExternal({ score: 50, confidence: 3 }, "generic", "2026-11-28")).toBeNull();
  });
  it("normalizes roxy-style payloads", () => {
    expect(mapExternal(normalizeRoxy({ overall_score: 7.5 }), "roxyapi", "2026-11-28")!.score).toBe(75);
    expect(mapExternal(normalizeRoxy({ data: { score: 62 } }), "roxyapi", "2026-11-28")!.score).toBe(62);
  });
});

describe("endpoint guard (SSRF)", () => {
  it("accepts public https only", () => {
    expect(endpointProblem("https://api.example.com/fs")).toBeNull();
    for (const bad of ["http://api.example.com", "https://127.0.0.1/x", "https://localhost/x", "https://10.0.0.5/x", "https://api.example.com:8443/x", "https://user:pw@api.example.com", "https://db.internal/x", "ftp://x.com", "not a url", "https://intranet/x"]) {
      expect(endpointProblem(bad), bad).not.toBeNull();
    }
  });
});

describe("listing → engine input", () => {
  const row = { property_type: "house", facing_deg: 180, facing_source: "compass", year_built: 2024, year_renovated: null, floor_number: null, land_shape: "square", fs_flags: ["BACK_SUPPORT"], fs_flags_remedied: [] };
  it("maps types, source and ignores unknown shapes", () => {
    const i = listingToInput(row, "88/8", null, "2026-11-28");
    expect(i.propertyType).toBe("detached_house");
    expect(i.facingSource).toBe("user");
    expect(i.landShape).toBe("square");
    expect(listingToInput({ ...row, land_shape: "weird" }, null, null).landShape).toBeNull();
  });
  it("does not score a listing without any feng shui data", () => {
    expect(hasFengShuiData({ ...row, facing_deg: null, fs_flags: [], land_shape: null })).toBe(false);
    expect(hasFengShuiData(row)).toBe(true);
  });
  it("personal profile changes the score vs generic", () => {
    const generic = analyze(listingToInput(row, "88/8", null, "2026-11-28"));
    const personal = analyze(listingToInput(row, "88/8", { birth_date: "1985-06-01", gender: "male", members: [], purpose: "live" }, "2026-11-28"));
    expect(personal.owner?.kua).toBe(6);
    expect(generic.owner).toBeUndefined();
    expect(personal.aspects.element).not.toBeNull();
    expect(LISTING_PATCH_OK).toBe(true);
  });
});
