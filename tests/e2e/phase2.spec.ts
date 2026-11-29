import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import sharp from "sharp";
import { adminClient, anonClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(300_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const IMG = (n: string) => path.resolve(`public/images/home/${n}.webp`);

async function uploadPhotos(page: Page, names: string[]) {
  await page.getByTestId("photo-input").setInputFiles(names.map(IMG));
  await expect(page.getByTestId("media-item")).toHaveCount(names.length, { timeout: 60_000 });
}

// ───────────────────────── สิทธิ์ลงประกาศ ─────────────────────────
test("a customer-only user cannot list; admin can switch owner listing off and on", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const customer = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const flagsBefore = (await sb.from("platform_settings").select("flags").eq("id", 1).single()).data?.flags ?? {};
  try {
    await signIn(page, customer.email, customer.password);
    await page.goto("/owner/new");
    await expect(page.getByTestId("cannot-list")).toContainText("เจ้าของทรัพย์");
    await page.goto("/owner");
    // ผู้ซื้อล้วนเปิดหน้าเจ้าของตรง ๆ → server ตรวจบทบาทแล้วแจ้งสิทธิ์ (ไม่ใช่รายการทรัพย์)
    await expect(page.getByTestId("role-required")).toBeVisible();

    // ยิงตรงด้วย key สาธารณะ: เขียนตารางประกาศไม่ได้
    const c = await userClient(customer.email, customer.password);
    expect((await c.from("listings").insert({ slug: "qa-direct-insert", owner_id: customer.id, created_by: customer.id, property_type: "house" })).error).toBeTruthy();

    // เจ้าของ: ลงได้ → แอดมินปิดสวิตช์ → ลงไม่ได้ทันที (ตรวจที่ server ไม่ใช่แค่ซ่อนปุ่ม)
    await page.context().clearCookies();
    await signIn(page, owner.email, owner.password);
    await page.goto("/owner/new");
    await expect(page.getByTestId("new-listing-form")).toBeVisible();
    await sb.from("platform_settings").update({ flags: { ...flagsBefore, listing_by_owner: false } }).eq("id", 1).select("id");
    await page.goto("/owner/new");
    await expect(page.getByTestId("cannot-list")).toContainText("ปิดการลงประกาศ");
    await page.goto("/owner");
    await expect(page.getByTestId("new-listing")).toHaveCount(0);
  } finally {
    await sb.from("platform_settings").update({ flags: flagsBefore }).eq("id", 1).select("id");
    await customer.cleanup();
    await owner.cleanup();
  }
});

// ───────────────────────── ลงประกาศครบ 7 ขั้น → ส่งตรวจ → แอดมินอนุมัติ → สาธารณะเห็น ─────────────────────────
test("owner lists a house end-to-end, admin approves, public can find and view it", async ({ page, browser, baseURL, context }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  let slug = "";
  let listingId = "";
  try {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 13.861234, longitude: 100.512345 });
    await signIn(page, owner.email, owner.password);
    await page.goto("/owner/new");
    await page.getByTestId("new-type-house").click();
    await page.getByTestId("new-source-resale").click();
    await page.getByTestId("create-listing").click();
    await page.waitForURL(/\/owner\/[0-9a-f-]{36}\/edit/);
    listingId = page.url().match(/owner\/([0-9a-f-]{36})\/edit/)![1];

    // ขั้น 7 ก่อนกรอก: ยังขาดหลายอย่าง และส่งไม่ได้
    await page.getByTestId("step-7").click();
    await expect(page.getByTestId("problems")).toBeVisible();
    await expect(page.getByTestId("submit-listing")).toBeDisabled();
    await page.getByTestId("step-2").click();

    // 2 ที่ตั้ง
    await page.getByTestId("f-province").selectOption("nonthaburi");
    await page.getByTestId("f-district").fill("เมืองนนทบุรี");
    await page.getByTestId("use-my-location").click();
    await expect(page.getByTestId("coord-text")).toContainText("13.86123");
    await page.getByTestId("wiz-next").click();

    // 3 รายละเอียด (บ้านเดี่ยวมีห้องนอน/ที่ดิน; ไม่มีชั้นที่ตั้งห้อง/โควตาต่างชาติ)
    await expect(page.getByTestId("f-floor_number")).toHaveCount(0);
    await page.getByTestId("f-usable_area_sqm").fill("180");
    await page.getByTestId("f-land_area_sqw").fill("56");
    await page.getByTestId("f-bedrooms").fill("3");
    await page.getByTestId("f-bathrooms").fill("2");
    await page.getByRole("button", { name: "สระว่ายน้ำ" }).click();
    await page.getByTestId("wiz-next").click();

    // 4 ข้อเสนอ: ขาย + เช่า (ประกัน+ล่วงหน้า = 4 เดือน เกินเพดาน 3 → มีคำเตือน แต่บันทึกได้)
    await page.getByTestId("offer-toggle-sale").check();
    await page.getByTestId("o-sale-price").fill("4290000");
    await page.getByTestId("offer-toggle-rent").check();
    await page.getByTestId("o-rent-price").fill("25000");
    await page.getByTestId("o-rent-deposit").fill("2");
    await page.getByTestId("o-rent-advance").fill("2");
    await expect(page.getByTestId("o-flag-flag_rent_over_cap")).toBeVisible();
    await page.getByTestId("offer-toggle-leasehold").check();
    await page.getByTestId("o-leasehold-price").fill("3000000");
    await page.getByTestId("o-leasehold-lease_years").fill("31");
    await expect(page.getByTestId("o-err-err_offer_lease_years")).toBeVisible();
    await page.getByTestId("o-leasehold-lease_years").fill("30");
    await expect(page.getByTestId("o-flag-flag_lease_must_register")).toBeVisible();
    await page.getByTestId("offer-toggle-leasehold").uncheck();
    await page.getByTestId("wiz-next").click();

    // 5 รูป: อัปโหลด 3 รูป (ย่อ+ลายน้ำที่ server) → ตั้งปก/เรียง/ลบ
    await uploadPhotos(page, ["house", "villa", "condo"]);
    await expect(page.getByText("ภาพปก", { exact: true })).toHaveCount(1);
    await page.getByTestId("set-cover").first().click();
    await page.getByRole("button", { name: "เลื่อนไปก่อน" }).nth(2).click();
    await page.getByTestId("delete-media").last().click();
    await expect(page.getByTestId("media-item")).toHaveCount(2, { timeout: 30_000 });
    await page.getByTestId("photo-input").setInputFiles([IMG("house"), IMG("villa")]);
    await expect(page.getByTestId("media-item")).toHaveCount(4, { timeout: 60_000 });
    await page.getByTestId("link-video").fill("https://evil.example/x");
    await page.getByTestId("add-link-video").click();
    await expect(page.getByTestId("editor-error")).toContainText("YouTube");
    await page.getByTestId("link-video").fill("https://youtu.be/dQw4w9WgXcQ");
    await page.getByTestId("add-link-video").click();
    await page.getByTestId("wiz-next").click();

    // 6 ข้อความ
    await page.getByTestId("f-title_th").fill("QA บ้านเดี่ยว 2 ชั้น นนทบุรี ใกล้รถไฟฟ้า");
    await page.getByTestId("f-description_th").fill("บ้านเดี่ยว 2 ชั้น สภาพดีมาก รีโนเวตใหม่ ใกล้รถไฟฟ้าสายสีม่วง เดินทางสะดวก ร่มรื่น");
    await page.getByTestId("f-title_en").fill("QA Two-storey house in Nonthaburi near the MRT");
    await page.getByTestId("wiz-next").click();

    // 7 ตรวจและส่ง
    await expect(page.getByTestId("ready")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("submit-listing")).toBeEnabled();
    await page.getByTestId("submit-listing").click();
    await page.waitForURL(/\/owner\?submitted=/);
    await expect(page.getByTestId("submitted-banner")).toBeVisible();
    await expect(page.getByTestId("item-status")).toHaveText("รอตรวจ");

    const row = (await sb.from("listings").select("*").eq("id", listingId).single()).data!;
    slug = row.slug;
    expect(row.status).toBe("pending_review");
    expect(row.lat).toBe(13.861); // พิกัดสาธารณะปัดเศษ (ประมาณ)
    const priv = (await sb.from("listing_private").select("lat_exact, lng_exact").eq("listing_id", listingId).single()).data!;
    expect(priv.lat_exact).toBeCloseTo(13.861234, 5); // พิกัดจริงเก็บส่วนตัว
    const offers = (await sb.from("listing_offers").select("offer_type, price_thb, legal_flags").eq("listing_id", listingId)).data!;
    expect(offers.map((o) => o.offer_type).sort()).toEqual(["rent", "sale"]);
    expect(offers.find((o) => o.offer_type === "rent")?.legal_flags).toContain("flag_rent_over_cap");
    expect(row.min_sale_thb).toBe(4290000);
    expect(row.min_rent_thb).toBe(25000);

    // ยังไม่เผยแพร่: คนทั่วไปและผู้ใช้อื่นมองไม่เห็น
    const anon = await (await browser.newContext({ baseURL })).newPage();
    expect((await anon.goto(`/p/${slug}`))?.status()).toBe(404);
    await anon.goto("/search?q=QA");
    await expect(anon.getByTestId("no-results").or(anon.getByTestId("results"))).toBeVisible();
    expect(await anon.getByText("QA บ้านเดี่ยว").count()).toBe(0);
    // เจ้าของเปิดดูตัวอย่างของตัวเองได้ (ป้ายสถานะ)
    await page.goto(`/p/${slug}`);
    await expect(page.getByTestId("status-banner")).toContainText("ยังไม่เผยแพร่");

    // เจ้าของแก้ระหว่างรอตรวจไม่ได้ (ล็อก) → ต้องถอนกลับก่อน
    await page.goto(`/owner/${listingId}/edit`);
    await expect(page.getByTestId("withdraw")).toBeVisible();
    await page.getByTestId("withdraw").click();
    await expect(page.getByTestId("withdraw")).toHaveCount(0, { timeout: 15_000 });
    await page.getByTestId("step-7").click();
    await page.getByTestId("submit-listing").click();
    await page.waitForURL(/\/owner\?submitted=/);

    // แอดมิน: ปฏิเสธพร้อมเหตุผล → เจ้าของเห็นเหตุผล → ส่งใหม่ → อนุมัติ
    const apage = await (await browser.newContext({ baseURL })).newPage();
    await signIn(apage, admin.email, admin.password);
    await apage.goto("/admin/listings");
    const item = apage.locator(`[data-testid="adm-item"][data-slug="${slug}"]`);
    await expect(item).toBeVisible();
    await item.getByTestId("adm-reject").click();
    await item.getByTestId("adm-reject-confirm").click();
    await expect(apage.getByTestId("adm-error")).toContainText("เหตุผล");
    await item.getByTestId("adm-reason").fill("รูปภาพไม่ชัดเจน กรุณาถ่ายใหม่");
    await item.getByTestId("adm-reject-confirm").click();
    await expect(item).toHaveCount(0, { timeout: 20_000 });
    await page.goto("/owner");
    await expect(page.getByTestId("item-reason")).toContainText("รูปภาพไม่ชัดเจน");
    await page.getByTestId("edit").click();
    await page.getByTestId("step-7").click();
    await expect(page.getByTestId("review-note")).toContainText("รูปภาพไม่ชัดเจน");
    await page.getByTestId("submit-listing").click();
    await page.waitForURL(/\/owner\?submitted=/);

    await apage.goto("/admin/listings");
    await expect(item).toBeVisible();
    await item.getByTestId("adm-approve").click();
    await expect(item).toHaveCount(0, { timeout: 20_000 });
    expect((await sb.from("listings").select("status, published_at").eq("id", listingId).single()).data?.status).toBe("published");

    // สาธารณะ: เห็นในผลค้นหา/หน้าทรัพย์ พร้อมข้อมูลครบ
    await anon.goto("/search?mode=buy&q=" + encodeURIComponent("นนทบุรี"));
    const card = anon.locator(`[data-testid="listing-card"][data-slug="${slug}"]`);
    await expect(card).toBeVisible();
    await expect(card.getByTestId("card-price")).toHaveText("฿4,290,000");
    await anon.goto("/search?mode=rent&q=" + encodeURIComponent("นนทบุรี"));
    await expect(anon.locator(`[data-testid="listing-card"][data-slug="${slug}"]`).getByTestId("card-price")).toContainText("฿25,000");
    await anon.goto(`/p/${slug}`);
    await expect(anon.getByTestId("listing-title")).toContainText("QA บ้านเดี่ยว");
    await expect(anon.getByTestId("gallery-counter")).toContainText("1 / 4");
    await expect(anon.getByTestId("facts")).toContainText("180");
    await expect(anon.getByTestId("offer-price")).toHaveText("฿4,290,000");
    await anon.getByTestId("offer-tab-rent").click();
    await expect(anon.getByTestId("offer-price")).toContainText("฿25,000");
    await expect(anon.getByTestId("offer-panel")).toContainText("ประกัน 2 เดือน");
    await expect(anon.getByTestId("embeds").locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
    expect(await anon.locator('script[type="application/ld+json"]').first().evaluate((e) => e.textContent)).toContain("RealEstateListing");
    await expect(anon.locator('meta[property="og:image"]')).toHaveAttribute("content", /listing-media/);
    await expect(anon.getByTestId("contact-signin")).toBeVisible();
    // ข้อมูลส่วนตัวไม่รั่วออกหน้าสาธารณะ/ API สาธารณะ
    const html = await anon.content();
    expect(html).not.toContain("100.512345");
    const pub = await anonClient().from("listing_private").select("*").eq("listing_id", listingId);
    expect(pub.data ?? []).toEqual([]);
    const sm = await anon.request.get("/sitemap.xml");
    expect(await sm.text()).toContain(`/p/${slug}`);
    expect(await noHorizontalScroll(anon)).toBe(true);

    // รูปที่เก็บ: WebP ไม่เกิน 1920px, ไม่มี EXIF
    const media = (await sb.from("listing_media").select("storage_path, width").eq("listing_id", listingId).eq("kind", "image")).data!;
    const f = await anon.request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-media/${media[0].storage_path}`);
    expect(f.headers()["content-type"]).toContain("image/webp");
    const meta = await sharp(await f.body()).metadata();
    expect(meta.width).toBeLessThanOrEqual(1920);
    expect(meta.exif).toBeUndefined();
    await anon.context().close();
    await apage.context().close();
  } finally {
    await owner.cleanup();
    await admin.cleanup();
  }
});

// ───────────────────────── RLS: ยิงตรงด้วย key สาธารณะ ─────────────────────────
test("RLS: drafts are private, owner-only writes, staff see all, private data stays private", async ({}, info) => {
  test.skip(desktopOnly(info));
  const a = await createTempUser({ admin: false, roles: ["owner"] });
  const b = await createTempUser({ admin: false, roles: ["owner"] });
  const staff = await createTempUser({ admin: false, roles: ["staff"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const draft = await seedListing({ ownerId: a.id, title: "QA draft A", status: "draft" });
    const pub = await seedListing({ ownerId: a.id, title: "QA public A", status: "published", offers: [{ type: "sale", price: 5_000_000 }, { type: "rent_short", price: 9000, extra: { min_term_days: 14, license_kind: "hotel_license", license_no: "HL-001/2568", license_status: "pending" } }] });
    ids.push(draft.id, pub.id);
    await sb.from("listing_private").insert({ listing_id: pub.id, address_line: "ลับ 99/9", lat_exact: 13.8, lng_exact: 100.5 });

    const anon = anonClient();
    const A = await userClient(a.email, a.password);
    const B = await userClient(b.email, b.password);
    const S = await userClient(staff.email, staff.password);

    // ร่างของ A: A เห็น, staff เห็น, B และคนทั่วไปไม่เห็น
    expect((await A.from("listings").select("id").eq("id", draft.id)).data?.length).toBe(1);
    expect((await S.from("listings").select("id").eq("id", draft.id)).data?.length).toBe(1);
    expect((await B.from("listings").select("id").eq("id", draft.id)).data).toEqual([]);
    expect((await anon.from("listings").select("id").eq("id", draft.id)).data).toEqual([]);
    // ประกาศที่เผยแพร่: ทุกคนเห็น
    expect((await anon.from("listings").select("id").eq("id", pub.id)).data?.length).toBe(1);

    // เช่าระยะสั้นที่ยังไม่ผ่านการตรวจใบอนุญาต: คนทั่วไป/ผู้ใช้อื่นไม่เห็น; เจ้าของและทีมงานเห็น
    const offersOf = async (c: typeof anon) => (await c.from("listing_offers").select("offer_type").eq("listing_id", pub.id)).data?.map((o) => o.offer_type).sort();
    expect(await offersOf(anon)).toEqual(["sale"]);
    expect(await offersOf(B)).toEqual(["sale"]);
    expect(await offersOf(A)).toEqual(["rent_short", "sale"]);
    expect(await offersOf(S)).toEqual(["rent_short", "sale"]);

    // ข้อมูลส่วนตัว (ที่อยู่เต็ม/พิกัดจริง): เจ้าของและทีมงานเท่านั้น
    const priv = async (c: typeof anon) => (await c.from("listing_private").select("address_line").eq("listing_id", pub.id)).data ?? [];
    expect((await priv(A)).length).toBe(1);
    expect((await priv(S)).length).toBe(1);
    expect(await priv(B)).toEqual([]);
    expect(await priv(anon)).toEqual([]);

    // เขียนตรงไม่ได้ ไม่ว่าจะเป็นเจ้าของเองหรือคนอื่น
    for (const c of [A, B, anon]) {
      expect((await c.from("listings").update({ status: "published" }).eq("id", draft.id).select("id")).data ?? []).toEqual([]);
      expect((await c.from("listings").delete().eq("id", pub.id).select("id")).data ?? []).toEqual([]);
      expect((await c.from("listing_offers").update({ price_thb: 1 }).eq("listing_id", pub.id).select("id")).data ?? []).toEqual([]);
      expect((await c.from("listing_media").insert({ listing_id: pub.id, kind: "video", url: "https://youtu.be/x" })).error).toBeTruthy();
    }
    expect((await A.from("listings").update({ title_th: "แก้เอง" }).eq("id", pub.id).select("id")).error).toBeTruthy();
    expect((await sb.from("listings").select("title_th").eq("id", pub.id).single()).data?.title_th).toBe("QA public A");

    // ตรวจใบอนุญาต: เปลี่ยนเป็น verified ผ่านการเขียนตรงไม่ได้; ฐานข้อมูลบังคับต้องมีผู้ตรวจ+เวลา
    expect((await A.from("listing_offers").update({ license_status: "verified" }).eq("listing_id", pub.id).select("id")).data ?? []).toEqual([]);
    const bad = await sb.from("listing_offers").update({ license_status: "verified" }).eq("listing_id", pub.id).eq("offer_type", "rent_short").select("id");
    expect(bad.error?.message).toMatch(/offers_verified_has_checker/);

    // รายการโปรด: ใส่ได้เฉพาะประกาศสาธารณะ ของใครของมัน
    expect((await B.from("favorites").insert({ user_id: b.id, listing_id: draft.id })).error).toBeTruthy();
    expect((await B.from("favorites").insert({ user_id: b.id, listing_id: pub.id })).error).toBeNull();
    expect((await B.from("favorites").insert({ user_id: a.id, listing_id: pub.id })).error).toBeTruthy();
    expect((await A.from("favorites").select("listing_id")).data).toEqual([]);
    expect((await B.from("favorites").select("listing_id")).data?.length).toBe(1);
    expect((await anon.from("favorites").select("listing_id")).data ?? []).toEqual([]);

    // เวอร์ชัน/ประวัติ: เจ้าของอ่านได้ คนอื่นไม่ได้; ประวัติราคาเห็นสาธารณะ
    await sb.from("listings").update({ title_th: "QA public A v2" }).eq("id", pub.id).select("id");
    expect((await A.from("listing_versions").select("id").eq("listing_id", pub.id)).data?.length).toBeGreaterThan(0);
    expect((await B.from("listing_versions").select("id").eq("listing_id", pub.id)).data ?? []).toEqual([]);
    expect((await anon.from("listing_price_history").select("price_thb").eq("listing_id", pub.id)).data?.length).toBeGreaterThan(0);
    // ไฟล์รูป: คนทั่วไปอัปโหลด/ลบไฟล์ใน bucket ไม่ได้
    const up = await B.storage.from("listing-media").upload(`${pub.id}/evil.webp`, new Blob(["x"]), { contentType: "image/webp" });
    expect(up.error).toBeTruthy();
  } finally {
    await deleteListings(ids);
    await a.cleanup(); await b.cleanup(); await staff.cleanup();
  }
});

// ───────────────────────── เช่าระยะสั้น 2–4 สัปดาห์: ต้องมีใบอนุญาต + ทีมงานตรวจ ─────────────────────────
test("short stay needs a licence and staff verification before it is public", async ({ page, browser, baseURL }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  const flagsBefore = (await sb.from("platform_settings").select("flags").eq("id", 1).single()).data?.flags ?? {};
  let id = "";
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA short stay villa", status: "draft", type: "pool_villa", offers: [{ type: "sale", price: 9_000_000 }], images: 3 });
    id = l.id;
    await signIn(page, owner.email, owner.password);
    await page.goto(`/owner/${id}/edit`);
    await page.getByTestId("step-4").click();
    await page.getByTestId("offer-toggle-rent_short").check();
    await expect(page.getByTestId("short-warning")).toContainText("30 วัน");
    await page.getByTestId("o-rent_short-price").fill("21000");
    await page.getByTestId("o-rent_short-min_term_days").fill("45");
    await expect(page.getByTestId("o-err-err_offer_short_days")).toBeVisible();
    await expect(page.getByTestId("o-err-err_offer_license_required")).toBeVisible();
    await page.getByTestId("o-rent_short-min_term_days").fill("14");
    await page.getByTestId("o-license-kind").selectOption("hotel_license");
    await page.getByTestId("o-license-no").fill("x");
    await expect(page.getByTestId("o-err-err_offer_license_format")).toBeVisible();
    await page.getByTestId("o-license-no").fill("HL-777/2568");
    await expect(page.getByTestId("save-state")).toHaveText("บันทึกอัตโนมัติแล้ว", { timeout: 15_000 });
    const o1 = (await sb.from("listing_offers").select("license_status, license_no, min_term_days").eq("listing_id", id).eq("offer_type", "rent_short").single()).data!;
    expect(o1).toEqual({ license_status: "pending", license_no: "HL-777/2568", min_term_days: 14 });

    // ผู้ใช้ปลอมสถานะ "ผ่านแล้ว" ผ่านหน้าจอไม่ได้: แก้เลขใบอนุญาต → กลับเป็นรอตรวจเสมอ
    await sb.from("listing_offers").update({ license_status: "verified", license_checked_by: admin.id, license_checked_at: new Date().toISOString() }).eq("listing_id", id).eq("offer_type", "rent_short").select("id");
    await page.reload();
    await page.getByTestId("step-4").click();
    await expect(page.getByTestId("license-status")).toContainText("ตรวจแล้ว");
    await page.getByTestId("o-license-no").fill("HL-888/2568");
    await expect(page.getByTestId("save-state")).toHaveText("บันทึกอัตโนมัติแล้ว", { timeout: 15_000 });
    const o2 = (await sb.from("listing_offers").select("license_status, license_checked_by").eq("listing_id", id).eq("offer_type", "rent_short").single()).data!;
    expect(o2).toEqual({ license_status: "pending", license_checked_by: null });

    // เผยแพร่แล้วแต่ข้อเสนอเช่าระยะสั้นยังซ่อนจากสาธารณะ จนกว่าทีมงานตรวจผ่าน
    await sb.from("listings").update({ status: "published", published_at: new Date().toISOString() }).eq("id", id).select("id");
    const anon = await (await browser.newContext({ baseURL })).newPage();
    await anon.goto(`/p/${l.slug}`);
    await expect(anon.getByTestId("offer-tab-rent_short")).toHaveCount(0);
    await expect(anon.getByTestId("offer-tab-sale")).toBeVisible();

    const apage = await (await browser.newContext({ baseURL })).newPage();
    await signIn(apage, admin.email, admin.password);
    await apage.goto("/admin/listings?status=published");
    const item = apage.locator(`[data-testid="adm-item"][data-slug="${l.slug}"]`);
    await expect(item.getByTestId("adm-license-no")).toHaveText("HL-888/2568");
    await item.getByTestId("license-ok").click();
    await expect(item.getByTestId("adm-license")).toContainText("ตรวจแล้ว", { timeout: 20_000 });
    const o3 = (await sb.from("listing_offers").select("license_status, license_checked_by, license_checked_at").eq("listing_id", id).eq("offer_type", "rent_short").single()).data!;
    expect(o3.license_status).toBe("verified");
    expect(o3.license_checked_by).toBe(admin.id);
    expect(o3.license_checked_at).toBeTruthy();
    await anon.reload();
    await expect(anon.getByTestId("offer-tab-rent_short")).toBeVisible();
    await anon.getByTestId("offer-tab-rent_short").click();
    await expect(anon.getByTestId("offer-panel")).toContainText("14 วัน");

    // แอดมินปิดสวิตช์เช่าระยะสั้น → บันทึกข้อเสนอนี้ไม่ได้ (ตรวจที่ server)
    await sb.from("platform_settings").update({ flags: { ...flagsBefore, short_stay: false } }).eq("id", 1).select("id");
    await sb.from("listings").update({ status: "draft" }).eq("id", id).select("id");
    await page.goto(`/owner/${id}/edit`);
    await page.getByTestId("step-4").click();
    await expect(page.getByTestId("offer-toggle-rent_short")).toBeDisabled();
    await anon.context().close();
    await apage.context().close();
  } finally {
    await sb.from("platform_settings").update({ flags: flagsBefore }).eq("id", 1).select("id");
    await owner.cleanup();
    await admin.cleanup();
  }
});

// ───────────────────────── ค้นหา ─────────────────────────
test("search: filters, sort, text and Thai province search, pagination, map view", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const T = "QA" + Date.now().toString(36); // ชื่อเฉพาะรอบนี้ ไม่ปนกับข้อมูลอื่น
    const mk = async (o: Parameters<typeof seedListing>[0]) => { const l = await seedListing({ ...o, ownerId: owner.id, title: o.title.replace("QA", T) }); ids.push(l.id); return l; };
    await mk({ title: "QA บ้านเดี่ยวภูเก็ต", type: "house", province: "phuket", beds: 4, offers: [{ type: "sale", price: 12_000_000 }, { type: "rent", price: 60000 }], lat: 7.9, lng: 98.3 });
    await mk({ title: "QA คอนโดกรุงเทพ ราคาถูก", type: "condo", province: "bangkok", beds: 1, source: "bank_npa", offers: [{ type: "sale", price: 2_500_000 }], lat: 13.75, lng: 100.5 });
    await mk({ title: "QA คอนโดเช่า สุขุมวิท", type: "condo", province: "bangkok", beds: 2, offers: [{ type: "rent", price: 30000 }, { type: "rent_to_own", price: 20000, extra: { details: { option_price_thb: 5_000_000 } } }] });
    await mk({ title: "QA ทาวน์เฮาส์ นนทบุรี", type: "townhouse", province: "nonthaburi", beds: 3, offers: [{ type: "sale", price: 4_100_000 }] });
    await mk({ title: "QA ร่างที่ไม่ควรเห็น", status: "draft", offers: [{ type: "sale", price: 1_000_000 }] });
    const cards = page.locator('[data-testid="listing-card"]');
    const count = async (qs: string) => { await page.goto(`/search?q=${T}${qs}`); await expect(page.getByTestId("result-count")).toBeVisible(); return Number((await page.getByTestId("result-count").innerText()).replace(/[^\d]/g, "").slice(0, 3)); };

    expect(await count("")).toBe(4); // ไม่รวมร่าง
    expect(await count("&mode=buy")).toBe(4); // ซื้อ = ขาย + ขายดาวน์ + เช่าซื้อ
    expect(await count("&mode=rent")).toBe(2);
    expect(await count("&type=condo")).toBe(2);
    expect(await count("&source=bank_npa")).toBe(1);
    expect(await count("&province=phuket")).toBe(1);
    expect(await count("&mode=buy&min=3000000&max=5000000")).toBe(1);
    expect(await count("&mode=buy&max=3000000")).toBe(1);
    expect(await count("&beds=3")).toBe(2);
    expect(await count("&mode=rent&min=40000")).toBe(1);
    // ค้นด้วยชื่อจังหวัดภาษาไทย/อังกฤษ และคำในชื่อ
    await page.goto("/search?q=" + encodeURIComponent(T + " ภูเก็ต"));
    await expect(cards).toHaveCount(1);
    await page.goto("/search?q=" + encodeURIComponent(T + " Bangkok"));
    await expect(cards).toHaveCount(2);
    await page.goto("/search?q=" + encodeURIComponent(T + " ทาวน์เฮาส์"));
    await expect(cards).toHaveCount(1);
    // ค่าพารามิเตอร์แปลกปลอมถูกทิ้ง ไม่ทำให้พัง
    const r = await page.goto("/search?mode=hack&type=%27%3B--&min=-5&max=abc&page=99999&sort=drop");
    expect(r?.status()).toBe(200);
    // เรียงราคา
    await page.goto(`/search?q=${T}&mode=buy&sort=price_asc`);
    await expect(page.getByTestId("card-price").first()).toHaveText("฿2,500,000");
    await page.goto(`/search?q=${T}&mode=buy&sort=price_desc`);
    await expect(page.getByTestId("card-price").first()).toHaveText("฿12,000,000");
    // โหมดเช่า: การ์ดแสดงราคาเช่ารายเดือน
    await page.goto(`/search?q=${T}&mode=rent&sort=price_asc`);
    await expect(page.getByTestId("card-price").first()).toContainText("/ เดือน");
    // แผนที่
    await page.goto(`/search?q=${T}&view=map`);
    await expect(page.getByTestId("map")).toBeVisible();
    // ตัวกรองผ่านฟอร์ม
    await page.goto("/search");
    await page.getByTestId("f-province").selectOption("bangkok");
    await page.getByTestId("search-q").fill(T);
    await page.getByTestId("search-submit").click();
    await page.waitForURL(/province=bangkok/);
    await expect(cards).toHaveCount(2);
    await page.getByTestId("reset-filters").click();
    await page.waitForURL((u) => u.pathname === "/search" && !u.search);
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});

test("search paginates 12 per page", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    for (let i = 0; i < 14; i++) ids.push((await seedListing({ ownerId: owner.id, title: `QA หน้า ${String(i).padStart(2, "0")}`, province: "krabi", offers: [{ type: "sale", price: 1_000_000 + i * 1000 }] })).id);
    await page.goto("/search?province=krabi&sort=price_asc");
    await expect(page.getByTestId("result-count")).toContainText("14");
    await expect(page.locator('[data-testid="listing-card"]')).toHaveCount(12);
    await page.getByRole("link", { name: /ถัดไป/ }).click();
    await page.waitForURL(/page=2/);
    await expect(page.locator('[data-testid="listing-card"]')).toHaveCount(2);
    await page.getByRole("link", { name: /ก่อนหน้า/ }).click();
    await page.waitForURL((u) => !u.search.includes("page="));
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});

// ───────────────────────── รายการโปรด / เปรียบเทียบ / ดูล่าสุด / ทรัพย์ของฉัน ─────────────────────────
test("favourites, compare, recently viewed and the owner dashboard lifecycle", async ({ page, browser, baseURL }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const a = await seedListing({ ownerId: owner.id, title: "QA รายการโปรด A", province: "chiang_mai", offers: [{ type: "sale", price: 3_500_000 }], images: 3 });
    const b = await seedListing({ ownerId: owner.id, title: "QA รายการโปรด B", province: "chiang_mai", offers: [{ type: "sale", price: 3_900_000 }], images: 1 });
    const draft = await seedListing({ ownerId: owner.id, title: "QA ร่างของฉัน", status: "draft" });
    ids.push(a.id, b.id, draft.id);

    // ไม่ล็อกอิน: กดหัวใจ → พาไปเข้าสู่ระบบแล้วกลับมาที่เดิม
    await page.goto("/search?province=chiang_mai&q=QA");
    await page.locator(`[data-slug="${a.slug}"]`).getByTestId("favorite").click();
    await page.waitForURL(/\/login\?next=/);
    await signIn(page, buyer.email, buyer.password);
    await page.goto("/search?province=chiang_mai&q=QA");
    const cardA = page.locator(`[data-slug="${a.slug}"]`);
    await cardA.getByTestId("favorite").click();
    await expect(cardA.getByTestId("favorite")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await sb.from("favorites").select("listing_id").eq("user_id", buyer.id)).data?.length, { timeout: 15_000 }).toBe(1);
    await page.goto("/saved");
    await expect(page.getByTestId("fav-list").locator(`[data-slug="${a.slug}"]`)).toBeVisible();
    await page.getByTestId("fav-list").locator(`[data-slug="${a.slug}"]`).getByTestId("favorite").click();
    await expect.poll(async () => (await sb.from("favorites").select("listing_id").eq("user_id", buyer.id)).data?.length, { timeout: 15_000 }).toBe(0);

    // เปรียบเทียบ (localStorage) + ดูล่าสุด
    await page.goto(`/p/${a.slug}`);
    await page.locator("aside").getByTestId("compare").click();
    await expect(page.locator("aside").getByTestId("compare")).toHaveAttribute("aria-pressed", "true");
    await page.goto(`/p/${b.slug}`);
    await page.locator("aside").getByTestId("compare").click();
    await page.goto("/compare");
    await expect(page.getByTestId("cmp-table")).toContainText("QA รายการโปรด A");
    await expect(page.getByTestId("cmp-table")).toContainText("QA รายการโปรด B");
    await expect(page.getByTestId("cmp-table")).toContainText("฿3,900,000");
    await page.getByTestId("cmp-remove").first().click();
    await expect(page.getByTestId("cmp-table")).not.toContainText("QA รายการโปรด A");
    await page.goto("/saved");
    await expect(page.getByTestId("recent-list").locator(`[data-slug="${a.slug}"]`)).toBeVisible();
    await page.getByTestId("recent-clear").click();
    await expect(page.getByTestId("recent-empty")).toBeVisible();

    // ทรัพย์ของฉัน: เจ้าของ
    await page.context().clearCookies();
    await signIn(page, owner.email, owner.password);
    await page.goto("/owner");
    await expect(page.getByTestId("owner-item")).toHaveCount(3);
    await page.getByTestId("tab-draft").click();
    await expect(page.getByTestId("owner-item")).toHaveCount(1);
    await page.getByTestId("tab-live").click();
    const itemA = page.locator(`[data-testid="owner-item"][data-slug="${a.slug}"]`);
    await itemA.getByTestId("confirm-available").click();
    await expect.poll(async () => (await sb.from("listings").select("last_confirmed_at").eq("id", a.id).single()).data?.last_confirmed_at).toBeTruthy();
    await expect(itemA.getByTestId("delete")).toHaveCount(0); // ประกาศที่เผยแพร่อยู่ลบตรง ๆ ไม่ได้
    await itemA.getByTestId("mark-sold").click();
    await expect(itemA.getByTestId("item-status")).toHaveText("ขายแล้ว", { timeout: 20_000 });
    // ขายแล้วยังเปิดหน้าทรัพย์ได้ พร้อมป้าย แต่หายจากผลค้นหา
    const pub = await (await browser.newContext({ baseURL })).newPage();
    await pub.goto(`/p/${a.slug}`);
    await expect(pub.getByTestId("status-banner")).toContainText("ขายแล้ว");
    await pub.goto("/search?province=chiang_mai&q=QA");
    await expect(pub.locator(`[data-slug="${a.slug}"]`)).toHaveCount(0);
    await pub.context().close();
    // เก็บเข้าคลัง → ลบ (ถังขยะ) → กู้คืน (กลับเป็นร่าง) ; แก้ไขทรัพย์คนอื่นไม่ได้
    await itemA.getByTestId("archive").click();
    await page.getByTestId("tab-draft").click(); // เก็บเข้าคลังแล้วย้ายไปแท็บ "ร่าง"
    const archivedA = page.locator(`[data-testid="owner-item"][data-slug="${a.slug}"]`);
    await expect(archivedA.getByTestId("item-status")).toHaveText("เก็บเข้าคลัง", { timeout: 20_000 });
    page.once("dialog", (d) => void d.accept());
    await archivedA.getByTestId("delete").click();
    await expect(archivedA).toHaveCount(0, { timeout: 20_000 });
    await page.getByTestId("tab-trash").click();
    await expect(page.getByTestId("owner-item")).toHaveCount(1);
    await page.getByTestId("restore").click();
    await expect(page.getByTestId("owner-item")).toHaveCount(0, { timeout: 20_000 });
    expect((await sb.from("listings").select("status, deleted_at").eq("id", a.id).single()).data).toEqual({ status: "draft", deleted_at: null });
    const other = await (await browser.newContext({ baseURL })).newPage();
    await signIn(other, buyer.email, buyer.password);
    expect((await other.goto(`/owner/${b.id}/edit`))?.status()).toBe(404);
    expect((await other.goto("/admin/listings"))?.status()).toBe(404);
    await other.context().close();
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
    await buyer.cleanup();
  }
});

// ───────────────────────── อัปโหลดรูป: ความปลอดภัย ─────────────────────────
test("photo upload rejects non-images, other people's listings and strips GPS EXIF", async ({ page, request }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const other = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA upload", status: "draft" });
    ids.push(l.id);
    // ไม่ล็อกอิน
    expect((await request.post(`/api/listings/${l.id}/media`, { multipart: { file: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff]) } } })).status()).toBe(401);
    await signIn(page, owner.email, owner.password);
    const post = (id: string, name: string, buf: Buffer, mime = "image/jpeg") =>
      page.request.post(`/api/listings/${id}/media`, { multipart: { file: { name, mimeType: mime, buffer: buf }, kind: "image" } });
    // ไฟล์ที่ไม่ใช่รูป (ใส่นามสกุล .jpg หลอก) / SVG / ใหญ่เกิน
    expect((await post(l.id, "fake.jpg", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).status()).toBe(415);
    expect((await post(l.id, "x.jpg", Buffer.from("not an image at all"))).status()).toBe(415);
    expect((await post(l.id, "big.jpg", Buffer.alloc(5 * 1024 * 1024, 1))).status()).toBe(413);
    // รูปจริงที่มี GPS EXIF → เก็บแล้วไม่มี EXIF
    const withGps = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: { r: 30, g: 90, b: 70 } } })
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "13/1 51/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "100/1 30/1 0/1" } }).jpeg().toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();
    const ok = await post(l.id, "gps.jpg", withGps);
    expect(ok.status()).toBe(200);
    const media = (await ok.json()).media as { storage_path: string; is_cover: boolean; width: number };
    expect(media.is_cover).toBe(true);
    expect(media.storage_path).toMatch(/^[0-9a-f-]{36}\/[a-z0-9]{20}\.webp$/); // ชื่อไฟล์สุ่ม ไม่ใช้ชื่อจากผู้ใช้
    const f = await request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-media/${media.storage_path}`);
    expect((await sharp(await f.body()).metadata()).exif).toBeUndefined();
    // ข้ามเว็บ (Origin อื่น) ถูกปฏิเสธ
    const cross = await page.request.post(`/api/listings/${l.id}/media`, { headers: { Origin: "https://evil.example" }, multipart: { file: { name: "a.jpg", mimeType: "image/jpeg", buffer: withGps }, kind: "image" } });
    expect(cross.status()).toBe(403);
    // คนอื่นอัปโหลดเข้าประกาศของเรา = เหมือนไม่มีอยู่
    const p2 = await page.context().browser()!.newPage({ baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100" });
    await signIn(p2, other.email, other.password);
    expect((await p2.request.post(`/api/listings/${l.id}/media`, { multipart: { file: { name: "a.jpg", mimeType: "image/jpeg", buffer: withGps }, kind: "image" } })).status()).toBe(404);
    expect((await sb.from("listing_media").select("id").eq("listing_id", l.id)).data?.length).toBe(1);
    await p2.close();
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
    await other.cleanup();
  }
});

// ───────────────────────── ค่ากำหนดกฎหมาย (แอดมิน) ─────────────────────────
test("admin legal limits change how offers are flagged", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  const before = (await sb.from("platform_settings").select("legal").eq("id", 1).single()).data?.legal ?? {};
  let id = "";
  try {
    const l = await seedListing({ ownerId: admin.id, title: "QA legal", status: "draft", offers: [{ type: "sale", price: 1_000_000 }] });
    id = l.id;
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/legal");
    await page.getByTestId("legal-rentCap").fill("2");
    await page.getByTestId("legal-shortMax").fill("45");
    await page.getByTestId("legal-save").click();
    await expect(page.getByRole("alert").filter({ hasText: "ไม่ถูกต้อง" })).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("legal-shortMax").fill("21");
    await page.getByTestId("legal-save").click();
    await expect(page.getByRole("status").filter({ hasText: "บันทึกแล้ว" })).toBeVisible({ timeout: 15_000 });
    expect((await sb.from("platform_settings").select("legal").eq("id", 1).single()).data?.legal).toEqual({ rent_cap_months: 2, short_rent_max_days: 21 });

    // ประกัน 1 + ล่วงหน้า 2 = 3 เดือน: เดิมไม่เตือน เพดานใหม่ 2 เดือน → เตือน
    await page.goto(`/owner/${id}/edit`);
    await page.getByTestId("step-4").click();
    await page.getByTestId("offer-toggle-rent").check();
    await page.getByTestId("o-rent-price").fill("20000");
    await page.getByTestId("o-rent-deposit").fill("1");
    await page.getByTestId("o-rent-advance").fill("2");
    await expect(page.getByTestId("o-flag-flag_rent_over_cap")).toBeVisible();
    // บันทึกต่อ audit
    const a = await sb.from("audit_log").select("action").eq("actor_id", admin.id).eq("action", "settings.legal");
    expect(a.data?.length).toBeGreaterThan(0);
  } finally {
    await sb.from("platform_settings").update({ legal: before }).eq("id", 1).select("id");
    await deleteListings(id ? [id] : []);
    await admin.cleanup();
  }
});

// ───────────────────────── มือถือ ─────────────────────────
test("mobile: wizard, search and listing page work at 390x844 without horizontal scroll", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA มือถือ", province: "phuket", offers: [{ type: "sale", price: 7_000_000 }, { type: "rent", price: 40000 }], images: 4 });
    ids.push(l.id);
    // ค้นหา + พับ/กางตัวกรอง
    await page.goto("/search");
    expect(await noHorizontalScroll(page)).toBe(true);
    await expect(page.getByTestId("f-province")).toBeHidden(); // ไม่มีตัวกรองที่ใช้อยู่ → พับไว้ในมือถือ
    await page.getByText("ตัวกรอง").first().click();
    await expect(page.getByTestId("f-province")).toBeVisible();
    // หน้าทรัพย์: แกลเลอรีปัดได้ ไม่ล้นจอ
    await page.goto(`/p/${l.slug}`);
    expect(await noHorizontalScroll(page)).toBe(true);
    await expect(page.getByTestId("gallery-track")).toBeVisible();
    await page.getByTestId("gallery-track").locator("button").first().click();
    await expect(page.getByTestId("lightbox")).toBeVisible();
    await page.getByRole("button", { name: "ปิด" }).click();
    // wizard
    await signIn(page, owner.email, owner.password);
    await page.goto("/owner/new");
    await page.getByTestId("new-type-condo").click();
    await page.getByTestId("create-listing").click();
    await page.waitForURL(/\/edit/);
    expect(await noHorizontalScroll(page)).toBe(true);
    await expect(page.getByTestId("wiz-progress")).toContainText("ขั้นที่ 1");
    await page.getByTestId("wiz-next").click();
    await expect(page.getByTestId("step-location")).toBeVisible();
    await page.getByTestId("wiz-next").click();
    await expect(page.getByTestId("f-floor_number")).toBeVisible(); // คอนโดมีชั้นที่ตั้งห้อง
    expect(await noHorizontalScroll(page)).toBe(true);
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});
