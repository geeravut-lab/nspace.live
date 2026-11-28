import { describe, expect, it } from "vitest";
import { PROVINCES, isProvinceKey, provinceName } from "@/lib/geo/provinces";
import { hasField, fieldsFor, PROPERTY_TYPES, MODE_OFFERS, OFFER_TYPES } from "@/lib/listings/constants";
import { checkOffer, DEFAULT_LEGAL, legalToColumn, parseLegal, type OfferInput } from "@/lib/listings/legal";
import { canSoftDelete, canTransition, nextStatuses } from "@/lib/listings/status";
import { checkOffers, listingPatchSchema, offersSchema, publicCoord, submitProblems } from "@/lib/listings/schema";
import { compassLabel, formatThb, intParam, pickDisplayOffer, priceLabel, sqwToRaiNganWa } from "@/lib/listings/format";
import { makeSlug, SLUG_RE } from "@/lib/listings/slug";

describe("provinces", () => {
  it("has all 77 provinces with unique keys and sane coordinates", () => {
    expect(PROVINCES.length).toBe(77);
    expect(new Set(PROVINCES.map((p) => p.key)).size).toBe(77);
    for (const p of PROVINCES) {
      expect(p.key).toMatch(/^[a-z_]{2,40}$/);
      expect(p.lat).toBeGreaterThan(5);
      expect(p.lat).toBeLessThan(21);
      expect(p.lng).toBeGreaterThan(97);
      expect(p.lng).toBeLessThan(106);
    }
    expect(provinceName("nonthaburi", "th")).toBe("นนทบุรี");
    expect(provinceName("phuket", "en")).toBe("Phuket");
    expect(isProvinceKey("atlantis")).toBe(false);
  });
});

describe("type-specific fields", () => {
  it("land has no rooms; condo has floor number and foreign quota", () => {
    expect(hasField("land", "bedrooms")).toBe(false);
    expect(hasField("land", "land_area_sqw")).toBe(true);
    expect(hasField("condo", "floor_number")).toBe(true);
    expect(hasField("condo", "foreign_quota")).toBe(true);
    expect(hasField("house", "foreign_quota")).toBe(false);
    for (const t of PROPERTY_TYPES) expect(fieldsFor(t).length).toBeGreaterThan(0);
  });
  it("buy, rent and invest offer types never overlap and cover every offer type", () => {
    const all = [...MODE_OFFERS.buy, ...MODE_OFFERS.rent, ...MODE_OFFERS.invest];
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...OFFER_TYPES].sort());
  });
});

describe("Thai legal offer checks", () => {
  const base: OfferInput = { offer_type: "sale", price_thb: 1_000_000 };
  it("rejects bad prices", () => {
    expect(checkOffer({ ...base, price_thb: 0 }).errors).toContain("err_offer_price");
    expect(checkOffer({ ...base, price_thb: -5 }).errors).toContain("err_offer_price");
    expect(checkOffer({ ...base, price_thb: 1e12 }).errors).toContain("err_offer_price");
    expect(checkOffer(base).errors).toEqual([]);
  });
  it("flags rent deposit+advance above the 2568 cap (3 months by default) without blocking", () => {
    const ok = checkOffer({ offer_type: "rent", price_thb: 20000, deposit_months: 2, advance_months: 1 });
    expect(ok.flags).toEqual([]);
    const over = checkOffer({ offer_type: "rent", price_thb: 20000, deposit_months: 2, advance_months: 2 });
    expect(over.errors).toEqual([]);
    expect(over.flags).toContain("flag_rent_over_cap");
    expect(checkOffer({ offer_type: "rent", price_thb: 1, deposit_months: 2, advance_months: 2 }, { ...DEFAULT_LEGAL, rentCapMonths: 5 }).flags).toEqual([]);
  });
  it("short stay (<30 days) requires a hotel licence / notification number and a 2–4 week term", () => {
    const short: OfferInput = { offer_type: "rent_short", price_thb: 15000, price_unit: "week", min_term_days: 14, license_kind: "hotel_license", license_no: "HL-123/2568" };
    expect(checkOffer(short).errors).toEqual([]);
    expect(checkOffer({ ...short, license_no: null }).errors).toContain("err_offer_license_required");
    expect(checkOffer({ ...short, license_kind: null }).errors).toContain("err_offer_license_required");
    expect(checkOffer({ ...short, license_no: "x" }).errors).toContain("err_offer_license_format");
    expect(checkOffer({ ...short, min_term_days: 7 }).errors).toContain("err_offer_short_days");
    expect(checkOffer({ ...short, min_term_days: 30 }).errors).toContain("err_offer_short_days");
    expect(checkOffer({ ...short, min_term_days: null }).errors).toContain("err_offer_short_days");
    expect(checkOffer({ ...short, price_unit: "month" }).errors).toContain("err_offer_unit");
  });
  it("leasehold is capped at 30 years and over 3 years must be registered", () => {
    expect(checkOffer({ offer_type: "leasehold", price_thb: 5e6, lease_years: 30 }).errors).toEqual([]);
    expect(checkOffer({ offer_type: "leasehold", price_thb: 5e6, lease_years: 31 }).errors).toContain("err_offer_lease_years");
    expect(checkOffer({ offer_type: "leasehold", price_thb: 5e6, lease_years: null }).errors).toContain("err_offer_lease_years");
    expect(checkOffer({ offer_type: "leasehold", price_thb: 5e6, lease_years: 3 }).flags).toEqual([]);
    expect(checkOffer({ offer_type: "leasehold", price_thb: 5e6, lease_years: 4 }).flags).toContain("flag_lease_must_register");
  });
  it("rent-to-own and down-payment transfer need their specific fields", () => {
    expect(checkOffer({ offer_type: "rent_to_own", price_thb: 15000, details: {} }).errors).toContain("err_offer_option_price");
    const rto = checkOffer({ offer_type: "rent_to_own", price_thb: 15000, details: { option_price_thb: 3e6, rent_credit_pct: 40, option_months: 24 } });
    expect(rto.errors).toEqual([]);
    expect(rto.flags).toContain("flag_rent_to_own_written");
    expect(checkOffer({ offer_type: "rent_to_own", price_thb: 15000, details: { option_price_thb: 3e6, rent_credit_pct: 120 } }).errors).toContain("err_offer_credit");
    expect(checkOffer({ offer_type: "down_transfer", price_thb: 500000, details: {} }).errors).toContain("err_offer_down_paid");
    const down = checkOffer({ offer_type: "down_transfer", price_thb: 500000, details: { down_paid_thb: 400000, remaining_thb: 2e6 } });
    expect(down.errors).toEqual([]);
    expect(down.flags).toContain("flag_down_developer_consent");
  });
  it("legal config is tolerant and stores only differences", () => {
    expect(parseLegal(null)).toEqual(DEFAULT_LEGAL);
    expect(parseLegal({ rent_cap_months: "x", short_rent_min_days: 99 })).toEqual(DEFAULT_LEGAL);
    const c = parseLegal({ rent_cap_months: 2, short_rent_min_days: 20, short_rent_max_days: 10 });
    expect(c.rentCapMonths).toBe(2);
    expect(c.shortRentMinDays).toBe(10); // สลับให้ min ≤ max
    expect(c.shortRentMaxDays).toBe(20);
    expect(legalToColumn(DEFAULT_LEGAL)).toEqual({});
    expect(parseLegal(legalToColumn(c))).toEqual(c);
  });
  it("aggregates errors and unique flags over many offers", () => {
    const r = checkOffers([
      { offer_type: "rent", price_thb: 1, deposit_months: 3, advance_months: 3 },
      { offer_type: "leasehold", price_thb: 1, lease_years: 40 },
    ]);
    expect(r.errors).toEqual([{ type: "leasehold", code: "err_offer_lease_years" }]);
    expect(r.flags).toEqual(["flag_rent_over_cap"]);
  });
});

describe("status machine", () => {
  it("owner flow: draft → pending → (staff) published; owner cannot self-publish", () => {
    expect(canTransition("owner", "draft", "pending_review")).toBe(true);
    expect(canTransition("owner", "draft", "published")).toBe(false);
    expect(canTransition("owner", "pending_review", "published")).toBe(false);
    expect(canTransition("staff", "pending_review", "published")).toBe(true);
    expect(canTransition("staff", "pending_review", "rejected")).toBe(true);
    expect(canTransition("owner", "rejected", "pending_review")).toBe(true);
  });
  it("owner can mark sold/rented/reserved and archive; cannot jump from archived to published", () => {
    for (const to of ["reserved", "sold", "rented", "archived"] as const) expect(canTransition("owner", "published", to)).toBe(true);
    expect(canTransition("owner", "archived", "published")).toBe(false);
    expect(canTransition("owner", "archived", "draft")).toBe(true);
    expect(canTransition("staff", "archived", "published")).toBe(true);
    expect(canTransition("owner", "published", "published")).toBe(false);
  });
  it("nextStatuses matches canTransition", () => {
    for (const s of ["draft", "pending_review", "published", "archived"] as const)
      for (const a of ["owner", "staff"] as const)
        for (const to of nextStatuses(a, s)) expect(canTransition(a, s, to)).toBe(true);
  });
  it("owner cannot delete a live listing; staff can delete anything", () => {
    expect(canSoftDelete("owner", "published")).toBe(false);
    expect(canSoftDelete("owner", "reserved")).toBe(false);
    expect(canSoftDelete("owner", "draft")).toBe(true);
    expect(canSoftDelete("owner", "archived")).toBe(true);
    expect(canSoftDelete("staff", "published")).toBe(true);
  });
});

describe("input validation", () => {
  it("normalises empty strings and rejects markup/unknown keys/out-of-range", () => {
    expect(listingPatchSchema.parse({ title_th: "  บ้านสวย  ", district: "" })).toEqual({ title_th: "บ้านสวย", district: null });
    expect(listingPatchSchema.safeParse({ title_th: "<script>x</script>" }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ status: "published" }).success).toBe(false); // สถานะแก้ผ่าน patch ไม่ได้
    expect(listingPatchSchema.safeParse({ owner_id: "x" }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ lat: 51.5 }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ lat: 13.8, lng: 100.5 }).success).toBe(true);
    expect(listingPatchSchema.safeParse({ province: "atlantis" }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ amenities: ["pool", "teleporter"] }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ bedrooms: 3.5 }).success).toBe(false);
    expect(listingPatchSchema.safeParse({ facing_deg: 360 }).success).toBe(false);
  });
  it("offers: one per type, valid shapes only", () => {
    expect(offersSchema.safeParse([{ offer_type: "sale", price_thb: 1e6 }, { offer_type: "sale", price_thb: 2e6 }]).success).toBe(false);
    expect(offersSchema.safeParse([{ offer_type: "sale", price_thb: 1e6 }, { offer_type: "rent", price_thb: 2e4 }]).success).toBe(true);
    expect(offersSchema.safeParse([{ offer_type: "barter", price_thb: 1 }]).success).toBe(false);
    expect(offersSchema.safeParse([{ offer_type: "sale", price_thb: 1e6, status: "x" }]).success).toBe(false);
  });
  it("public coordinates are rounded unless exact is chosen", () => {
    expect(publicCoord(13.861234567, "approx")).toBe(13.861);
    expect(publicCoord(13.861234567, "exact")).toBe(13.861235);
  });
});

describe("submit readiness", () => {
  const ready = {
    listing: { property_type: "house" as const, title_th: "บ้านเดี่ยว นนทบุรี", title_en: null, description_th: "บ้านเดี่ยว 2 ชั้น สภาพดีมาก ใกล้รถไฟฟ้า เดินทางสะดวก ", description_en: null, province: "nonthaburi", lat: 13.86, lng: 100.5, usable_area_sqm: 180, land_area_sqw: 56 },
    activeOffers: [{ offer_type: "sale" as const, price_thb: 4_290_000 }],
    imageCount: 5,
  };
  it("passes a complete listing", () => expect(submitProblems(ready)).toEqual([]));
  it("lists every missing piece", () => {
    const p = submitProblems({ listing: { ...ready.listing, title_th: null, description_th: "สั้น", province: null, lat: null, usable_area_sqm: null, land_area_sqw: null }, activeOffers: [], imageCount: 1 });
    expect(p).toEqual(["problem_title", "problem_description", "problem_province", "problem_location", "problem_area", "problem_offer", "problem_images"]);
  });
  it("land needs land area but not rooms; invalid offers block", () => {
    expect(submitProblems({ ...ready, listing: { ...ready.listing, property_type: "land", usable_area_sqm: null, land_area_sqw: 200 } })).toEqual([]);
    expect(submitProblems({ ...ready, activeOffers: [{ offer_type: "rent_short", price_thb: 1, min_term_days: 14 }] })).toContain("problem_offer_invalid");
  });
});

describe("formatting", () => {
  const units = { total: "", month: "เดือน", week: "สัปดาห์", night: "คืน", year: "ปี" };
  it("formats prices and units", () => {
    expect(formatThb(4290000, "en")).toBe("฿4,290,000");
    expect(priceLabel({ price_thb: 25000, price_unit: "month" }, "en", units)).toBe("฿25,000 / เดือน");
    expect(priceLabel({ price_thb: 4290000, price_unit: "total" }, "en", units)).toBe("฿4,290,000");
  });
  it("picks the display offer by mode", () => {
    const offers = [{ offer_type: "rent" as const }, { offer_type: "sale" as const }, { offer_type: "rent_short" as const }];
    expect(pickDisplayOffer(offers, "buy")?.offer_type).toBe("sale");
    expect(pickDisplayOffer(offers, "rent")?.offer_type).toBe("rent");
    expect(pickDisplayOffer([{ offer_type: "rent" as const }], "buy")?.offer_type).toBe("rent"); // ไม่มีข้อเสนอซื้อ → ใช้ที่มี
    expect(pickDisplayOffer([], "buy")).toBeNull();
  });
  it("converts Thai land units and compass", () => {
    expect(sqwToRaiNganWa(56)).toEqual({ rai: 0, ngan: 0, wa: 56 });
    expect(sqwToRaiNganWa(1234)).toEqual({ rai: 3, ngan: 0, wa: 34 });
    expect(compassLabel(135)).toBe("SE");
    expect(compassLabel(359)).toBe("N");
    expect(compassLabel(null)).toBeNull();
  });
  it("parses URL numbers safely", () => {
    expect(intParam("5000000", 0, 1e10)).toBe(5000000);
    expect(intParam("-5", 0, 100)).toBeNull();
    expect(intParam("1e9", 0, 1e10)).toBeNull();
    expect(intParam("abc", 0, 100)).toBeNull();
    expect(intParam(["7", "8"], 0, 10)).toBe(7);
    expect(intParam(undefined, 0, 10)).toBeNull();
  });
  it("slugs match the database constraint", () => {
    for (let i = 0; i < 50; i++) expect(makeSlug("pool_villa", "phuket")).toMatch(SLUG_RE);
    expect(makeSlug("house", null)).toMatch(/^house-th-[a-z0-9]{6}$/);
    expect(makeSlug("เรือน", "บางกอก")).toMatch(SLUG_RE);
  });
});

import { embedUrl } from "@/lib/listings/embed";
describe("embed urls", () => {
  it("embeds only known video providers (privacy-friendly YouTube)", () => {
    expect(embedUrl("video", "https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("video", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("video", "https://vimeo.com/123456789")).toBe("https://player.vimeo.com/video/123456789");
    expect(embedUrl("video", "https://evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(embedUrl("video", "http://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(embedUrl("video", "javascript:alert(1)")).toBeNull();
  });
  it("embeds known 360 providers only", () => {
    expect(embedUrl("tour360", "https://my.matterport.com/show/?m=abc123")).toContain("matterport.com/show");
    expect(embedUrl("tour360", "https://my.matterport.com/other")).toBeNull();
    expect(embedUrl("tour360", "https://kuula.co/share/collection/7abc")).toContain("kuula.co/share");
    expect(embedUrl("tour360", "https://evil.example/show/?m=1")).toBeNull();
  });
});
