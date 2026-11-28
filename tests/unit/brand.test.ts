import { describe, expect, it } from "vitest";
import {
  applyBrandNames, brandToColumn, checkFavicon, checkLogo, DEFAULT_BRAND, parseBrand, pngSize, validBrandName,
} from "@/lib/brand/brand";

function png(w: number, h: number, extra = 0): Uint8Array {
  const b = new Uint8Array(33 + extra);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const dv = new DataView(b.buffer);
  dv.setUint32(16, w);
  dv.setUint32(20, h);
  return b;
}

describe("validBrandName", () => {
  it("accepts normal names", () => {
    expect(validBrandName("NSpace")).toBe(true);
    expect(validBrandName("เอ็นสเปซ พร็อพเพอร์ตี้")).toBe(true);
  });
  it("rejects empty, long, html, control chars", () => {
    expect(validBrandName("")).toBe(false);
    expect(validBrandName("   ")).toBe(false);
    expect(validBrandName("x".repeat(41))).toBe(false);
    expect(validBrandName("<b>x</b>")).toBe(false);
    expect(validBrandName("a\nb")).toBe(false);
    expect(validBrandName(42)).toBe(false);
  });
});

describe("parseBrand / brandToColumn", () => {
  it("broken rows fall back to defaults", () => {
    expect(parseBrand(null)).toEqual(DEFAULT_BRAND);
    expect(parseBrand({ name_th: "<x>", logo: { mime: "image/svg+xml", version: 1 } })).toEqual(DEFAULT_BRAND);
    expect(parseBrand([1, 2])).toEqual(DEFAULT_BRAND);
  });
  it("round-trips and stores only differences", () => {
    expect(brandToColumn(DEFAULT_BRAND)).toEqual({});
    const b = { ...DEFAULT_BRAND, nameTh: "บ้านดี", logo: { mime: "image/png", version: 5 } };
    expect(brandToColumn(b)).toEqual({ name_th: "บ้านดี", logo: { mime: "image/png", version: 5 } });
    expect(parseBrand(brandToColumn(b))).toEqual(b);
  });
});

describe("applyBrandNames", () => {
  it("is a no-op with default names", () => {
    expect(applyBrandNames("เกี่ยวกับ NSpace", DEFAULT_BRAND, "th")).toBe("เกี่ยวกับ NSpace");
  });
  it("replaces once even when the new name contains the old one", () => {
    const b = { ...DEFAULT_BRAND, nameTh: "NSpace.live Premium", nameEn: "NSpace.live Premium", shortName: "NSpace Pro" };
    expect(applyBrandNames("ยินดีต้อนรับสู่ NSpace.live และ NSpace", b, "th")).toBe("ยินดีต้อนรับสู่ NSpace.live Premium และ NSpace Pro");
  });
  it("uses the language-specific full name", () => {
    const b = { ...DEFAULT_BRAND, nameTh: "เอ็นสเปซ", nameEn: "EnSpace" };
    expect(applyBrandNames("NSpace.live", b, "en")).toBe("EnSpace");
    expect(applyBrandNames("NSpace.live", b, "th")).toBe("เอ็นสเปซ");
  });
});

describe("image checks", () => {
  it("reads PNG size", () => {
    expect(pngSize(png(512, 256))).toEqual({ width: 512, height: 256 });
    expect(pngSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  it("favicon must be square PNG 192–1024", () => {
    expect(checkFavicon(png(512, 512))).toEqual({ ok: true, mime: "image/png" });
    expect(checkFavicon(png(512, 300))).toEqual({ ok: false, code: "err_favicon_square" });
    expect(checkFavicon(png(64, 64))).toEqual({ ok: false, code: "err_favicon_size" });
    expect(checkFavicon(png(2048, 2048))).toEqual({ ok: false, code: "err_favicon_size" });
    expect(checkFavicon(new Uint8Array([0xff, 0xd8, 0xff, 0]))).toEqual({ ok: false, code: "err_favicon_png" });
    expect(checkFavicon(png(512, 512, 600 * 1024))).toEqual({ ok: false, code: "err_image_too_big" });
  });
  it("logo sniffs bytes, not file names", () => {
    expect(checkLogo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ ok: true, mime: "image/jpeg" });
    expect(checkLogo(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toEqual({ ok: false, code: "err_image_type" });
  });
});
