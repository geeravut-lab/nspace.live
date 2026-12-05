import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { adminClient, anonClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(300_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const png = () => sharp({ create: { width: 60, height: 80, channels: 3, background: "#cfe3ff" } }).png().toBuffer();
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** เปิดฟีเจอร์ deals ชั่วคราว (คืนค่าเดิมใน finally) — settings มี cache 30 วินาที จึงรอจนหน้า /deals ไม่ 404 */
async function enableDeals(page: Page) {
  const sb = adminClient();
  const before = (await sb.from("platform_settings").select("flags").eq("id", 1).single()).data?.flags ?? {};
  const { deals: _drop, ...rest } = before as Record<string, unknown>;
  void _drop;
  await sb.from("platform_settings").update({ flags: rest }).eq("id", 1).select("id");
  await expect.poll(async () => (await page.request.get("/deals", { maxRedirects: 0 })).status(), { timeout: 60_000, intervals: [1000, 2000, 3000] }).not.toBe(404);
  return async () => { await sb.from("platform_settings").update({ flags: before }).eq("id", 1).select("id"); };
}

test("13-F: เจ้าของตั้งค่านายหน้า → เปิดดีลจากลีด → ปิดดีลพร้อมหลักฐาน → เจ้าหน้าที่ตรวจ → ใบแจ้ง → ชำระ → ดีลสมบูรณ์", async ({ page, browser, baseURL }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const staff = await createTempUser({ admin: true, roles: ["customer"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const l = await seedListing({ ownerId: owner.id, title: "QA ค่านายหน้า", offers: [{ type: "sale", price: 5_000_000 }] });
  let restore: (() => Promise<void>) | null = null;
  const ctxs: { close(): Promise<void> }[] = [];
  try {
    await sb.from("leads").insert({ listing_id: l.id, owner_id: owner.id, buyer_id: buyer.id, source: "chat" }).select("id");
    await signIn(page, owner.email, owner.password);
    restore = await enableDeals(page);

    // 1) เจ้าของตั้งข้อตกลง: ค่านอกช่วงถูกปฏิเสธ → ค่าที่ถูกต้องบันทึกได้ + แฮช 64 ตัว
    await page.goto(`/owner/${l.id}/edit`);
    const card = page.getByTestId("commission-card");
    await expect(card).toBeVisible();
    await page.getByTestId("cc-value").fill("9");
    await page.getByTestId("cc-sign").fill("สมชาย ทดสอบ");
    await page.getByTestId("cc-save").click();
    await expect(page.getByTestId("cc-msg")).toContainText("นอกช่วง");
    await page.getByTestId("cc-value").fill("3");
    await page.getByTestId("cc-tail").fill("180");
    await page.getByTestId("cc-save").click();
    await expect(page.getByTestId("commission-active")).toContainText("สมชาย ทดสอบ");
    const { data: cm } = await sb.from("listing_commissions").select("kind, value, tail_days, terms_hash, status").eq("listing_id", l.id).single();
    expect(cm).toMatchObject({ kind: "pct", tail_days: 180, status: "active" });
    expect(Number(cm!.value)).toBe(3);
    expect(cm!.terms_hash).toMatch(/^[0-9a-f]{64}$/);

    // 2) ผู้เข้าชมที่ไม่ล็อกอินเห็นโน้ตเปิดเผย (ไม่มีตัวเลข)
    const anon = await browser.newContext({ baseURL: baseURL! });
    ctxs.push(anon);
    const ap = await anon.newPage();
    await ap.goto(`/p/${l.slug}`);
    await expect(ap.getByTestId("deal-public-note")).toBeVisible();
    expect(await ap.getByTestId("deal-public-note").innerText()).not.toMatch(/\d%/);

    // 3) เปิดดีลจากลีด
    await page.goto("/owner/leads");
    await page.getByTestId("lead-deal-open").first().click();
    await expect(page).toHaveURL(/\/deals\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    const dealId = page.url().split("/").pop()!;
    await expect(page.getByTestId("deal-status")).toHaveAttribute("data-status", "open");
    await expect(page.getByTestId("deal-submit")).toBeDisabled();            // ยังไม่มีหลักฐาน/ราคา
    const { data: d0 } = await sb.from("deals").select("terms_kind, terms_value, platform_share_pct, tail_until, evidence").eq("id", dealId).single();
    expect(d0).toMatchObject({ terms_kind: "pct", platform_share_pct: 100 });
    expect(Number(d0!.terms_value)).toBe(3);
    expect((d0!.evidence as Record<string, unknown>).lead_at).toBeTruthy();

    // 4) ปิดดีล: อัปโหลดหลักฐาน + ราคา + วันที่ → รอตรวจ; ไฟล์ผิดชนิดถูกปฏิเสธ
    await page.getByTestId("deal-file").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("not an image at all, only words here") });
    await expect(page.getByTestId("deal-msg")).toBeVisible();
    await expect(page.getByTestId("deal-file")).toBeEnabled();
    await page.getByTestId("deal-file").setInputFiles({ name: "transfer.png", mimeType: "image/png", buffer: await png() });
    await expect(page.getByTestId("deal-evidence-count")).toHaveText("1/6", { timeout: 20_000 });
    await page.getByTestId("deal-price").fill("5000000");
    await page.getByTestId("deal-date").fill(today());
    await page.getByTestId("deal-submit").click();
    await expect(page.getByTestId("deal-review-wait")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("deal-status")).toHaveAttribute("data-status", "review");

    // 5) คนนอกดูดีล/หลักฐานไม่ได้ (404) และไม่มีแถวใน RLS
    const sp = await browser.newContext({ baseURL: baseURL! });
    ctxs.push(sp);
    const strangerPage = await sp.newPage();
    await signIn(strangerPage, stranger.email, stranger.password);
    expect((await strangerPage.goto(`/deals/${dealId}`))!.status()).toBe(404);
    expect((await strangerPage.request.get(`/api/deals/${dealId}/evidence?i=0`, { maxRedirects: 0 })).status()).toBe(404);
    const sc = await userClient(stranger.email, stranger.password);
    expect((await sc.from("deals").select("id").eq("id", dealId)).data ?? []).toHaveLength(0);
    expect((await sc.from("listing_commissions").select("listing_id").eq("listing_id", l.id)).data ?? []).toHaveLength(0);

    // 6) ผู้ซื้อยืนยัน (ดูหลักฐานของเจ้าของไม่ได้ในหน้า) + อัปโหลดหลักฐานไม่ได้
    const bp = await (await browser.newContext({ baseURL: baseURL! })).newPage();
    ctxs.push(bp.context());
    await signIn(bp, buyer.email, buyer.password);
    await bp.goto(`/deals/${dealId}`);
    await expect(bp.getByTestId("deal-evidence")).toHaveCount(0);
    expect((await bp.request.post(`/api/deals/${dealId}/evidence`, { multipart: { file: { name: "a.png", mimeType: "image/png", buffer: await png() } } })).status()).toBe(404);
    await bp.getByTestId("deal-confirm").click();
    await expect(bp.getByTestId("deal-buyer-confirmed")).toBeVisible({ timeout: 20_000 });

    // 7) เจ้าหน้าที่: คิวรอตรวจ → พรีวิวคำนวณ 3% × 5,000,000 = 150,000 + VAT 7% = 160,500 → อนุมัติ
    const sfp = await (await browser.newContext({ baseURL: baseURL! })).newPage();
    ctxs.push(sfp.context());
    await signIn(sfp, staff.email, staff.password);
    await sfp.goto("/admin/deals?status=review");
    const item = sfp.locator(`[data-testid="deal-item"][data-id="${dealId}"]`);
    await expect(item).toBeVisible();
    await expect(item.getByTestId("deal-preview")).toContainText("150,000");
    await expect(item.getByTestId("deal-preview")).toContainText("160,500");
    await item.getByTestId("deal-approve").click();
    await expect(item).toHaveCount(0, { timeout: 20_000 });
    const { data: d1 } = await sb.from("deals").select("status, commission_thb, platform_thb, vat_thb, payment_id, reviewed_by").eq("id", dealId).single();
    expect(d1!.status).toBe("invoiced");
    expect([Number(d1!.commission_thb), Number(d1!.platform_thb), Number(d1!.vat_thb)]).toEqual([150000, 150000, 10500]);
    expect(d1!.reviewed_by).toBe(staff.id);
    const { data: pay } = await sb.from("payments").select("id, kind, amount_thb, status, ref_code, user_id").eq("id", d1!.payment_id!).single();
    expect(pay).toMatchObject({ kind: "commission", status: "awaiting_payment", user_id: owner.id });
    expect(Number(pay!.amount_thb)).toBe(160500);

    // 8) เจ้าของเห็นใบแจ้ง → จ่ายด้วยสลิป → เจ้าหน้าที่อนุมัติสลิป → ดีลสมบูรณ์
    await page.goto(`/deals/${dealId}`);
    await expect(page.getByTestId("deal-total")).toContainText("160,500");
    await page.getByTestId("deal-pay").click();
    await expect(page).toHaveURL(new RegExp(`/pay/${pay!.id}$`));
    await page.getByTestId("slip-file").setInputFiles({ name: "slip.png", mimeType: "image/png", buffer: await png() });
    await page.getByTestId("slip-submit").click();
    await expect(page.getByTestId("pay-wait")).toBeVisible({ timeout: 20_000 });
    await sfp.goto("/admin/payments?status=awaiting_review");
    const prow = sfp.locator(`[data-testid="pay-item"][data-ref="${pay!.ref_code}"]`);
    await expect(prow).toBeVisible();
    await expect(prow).toHaveAttribute("data-kind", "commission");
    await prow.getByTestId("pay-approve").click();
    await expect(prow).toHaveCount(0, { timeout: 20_000 });
    const { data: d2 } = await sb.from("deals").select("status").eq("id", dealId).single();
    expect(d2!.status).toBe("paid");
    await page.goto(`/deals/${dealId}`);
    await expect(page.getByTestId("deal-status")).toHaveAttribute("data-status", "paid");

    // 9) บันทึกตรวจสอบ (audit) ของการอนุมัติดีล + ไม่มีปุ่มกระทำซ้ำเมื่อ paid
    const { data: au } = await sb.from("audit_log").select("action").eq("entity_id", dealId).like("action", "deal.%");
    expect((au ?? []).map((a) => a.action)).toEqual(expect.arrayContaining(["deal.open", "deal.submit_closing", "deal.approve"]));
    await expect(page.getByTestId("deal-cancel-open")).toHaveCount(0);
  } finally {
    for (const c of ctxs) await c.close().catch(() => undefined);
    if (restore) await restore();
    await deleteListings([l.id]);
    await Promise.all([owner.cleanup(), buyer.cleanup(), staff.cleanup(), stranger.cleanup()]);
  }
});

test("13-F: ยกเลิกดีลได้ก่อนโอน + เจ้าของ/ผู้ซื้อผิดสิทธิ์ทำไม่ได้ + เปิดดีลซ้ำไม่ได้ + RLS anon", async ({ page, browser, baseURL }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const l = await seedListing({ ownerId: owner.id, title: "QA ยกเลิกดีล", offers: [{ type: "rent", price: 20_000 }] });
  let restore: (() => Promise<void>) | null = null;
  try {
    await sb.from("leads").insert({ listing_id: l.id, owner_id: owner.id, buyer_id: buyer.id, source: "chat" }).select("id");
    await signIn(page, owner.email, owner.password);
    restore = await enableDeals(page);

    // ยังไม่มีข้อตกลง → ปุ่มเปิดดีลเป็นลิงก์ไปตั้งค่า (เปิดดีลไม่ได้)
    await page.goto("/owner/leads");
    await expect(page.getByTestId("lead-deal-setup").first()).toBeVisible();
    await expect(page.getByTestId("lead-deal-open")).toHaveCount(0);

    // ประกาศเช่า: ช่วงเดือน 0.5–1 → 2 เดือนถูกปฏิเสธ; 1 เดือนผ่าน
    await page.goto(`/owner/${l.id}/edit`);
    await expect(page.getByTestId("cc-kind").locator("option")).toHaveCount(2);   // เดือนค่าเช่า + คงที่ (ไม่มี %)
    await page.getByTestId("cc-kind").selectOption("rent_months");
    await page.getByTestId("cc-value").fill("2");
    await page.getByTestId("cc-sign").fill("สมหญิง ทดสอบ");
    await page.getByTestId("cc-save").click();
    await expect(page.getByTestId("cc-msg")).toContainText("นอกช่วง");
    await page.getByTestId("cc-value").fill("1");
    await page.getByTestId("cc-save").click();
    await expect(page.getByTestId("commission-active")).toBeVisible();

    await page.goto("/owner/leads");
    await page.getByTestId("lead-deal-open").first().click();
    await expect(page).toHaveURL(/\/deals\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    const dealId = page.url().split("/").pop()!;

    // ถอนข้อตกลงไม่ได้ขณะมีดีลเปิด
    await page.goto(`/owner/${l.id}/edit`);
    await expect(page.getByTestId("cc-withdraw")).toBeDisabled();

    // เปิดดีลซ้ำกับผู้ซื้อรายเดิมไม่ได้ (unique index) — ผ่านหน้าลีด: ลิงก์ไปยังดีลเดิมแทนปุ่มเปิด
    await page.goto("/owner/leads");
    await expect(page.getByTestId("lead-deal-link").first()).toBeVisible();
    await expect(page.getByTestId("lead-deal-open")).toHaveCount(0);

    // ผู้ซื้อยกเลิกไม่ได้ (ไม่มีปุ่ม + สิทธิ์ฝั่ง server)
    const bctx = await browser.newContext({ baseURL: baseURL! });
    const bp = await bctx.newPage();
    await signIn(bp, buyer.email, buyer.password);
    await bp.goto(`/deals/${dealId}`);
    await expect(bp.getByTestId("deal-cancel-open")).toHaveCount(0);
    await expect(bp.getByTestId("deal-close-form")).toHaveCount(0);
    await bctx.close();

    // เจ้าของยกเลิก (ต้องมีเหตุผล) → cancelled; ถอนข้อตกลงได้แล้ว; เปิดดีลใหม่ได้
    await page.goto(`/deals/${dealId}`);
    await page.getByTestId("deal-cancel-open").click();
    await expect(page.getByTestId("deal-cancel-confirm")).toBeDisabled();
    await page.getByTestId("deal-cancel-reason").fill("ผู้เช่าเปลี่ยนใจ");
    await page.getByTestId("deal-cancel-confirm").click();
    await expect(page.getByTestId("deal-status")).toHaveAttribute("data-status", "cancelled", { timeout: 20_000 });
    await page.goto(`/owner/${l.id}/edit`);
    await expect(page.getByTestId("cc-withdraw")).toBeEnabled();
    await page.goto("/owner/leads");
    await expect(page.getByTestId("lead-deal-open").first()).toBeVisible();

    // RLS: anon อ่านตารางใหม่ไม่ได้ + เขียนไม่ได้
    const an = anonClient();
    for (const t of ["deals", "listing_commissions", "deal_settings"] as const) {
      const r = await an.from(t).select("*").limit(1);
      expect(r.error || (r.data ?? []).length === 0).toBeTruthy();
    }
    expect((await an.from("deals").insert({ listing_id: l.id, owner_id: owner.id, buyer_id: buyer.id, kind: "sale", terms_kind: "fixed", terms_value: 1, terms_hash: "0".repeat(64), tail_until: today() })).error).toBeTruthy();
    // ผู้ใช้ล็อกอินเขียนตรงไม่ได้ (ต้องผ่าน server action)
    const oc = await userClient(owner.email, owner.password);
    expect((await oc.from("deals").update({ status: "paid" }).eq("id", dealId)).error ?? { ok: 1 }).toBeTruthy();
    const { data: still } = await sb.from("deals").select("status").eq("id", dealId).single();
    expect(still!.status).toBe("cancelled");
    expect((await oc.from("listing_commissions").update({ value: 0.1 }).eq("listing_id", l.id).select("listing_id")).data ?? []).toHaveLength(0);
  } finally {
    if (restore) await restore();
    await deleteListings([l.id]);
    await Promise.all([owner.cleanup(), buyer.cleanup()]);
  }
});

test("13-F: หน้าจอ 390/1280 ไม่ล้นแนวนอน + axe ผ่าน (การ์ดค่านายหน้า, รายการดีล, แอดมิน)", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const staff = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  const l = await seedListing({ ownerId: owner.id, title: "QA จอ ค่านายหน้า", offers: [{ type: "sale", price: 3_000_000 }, { type: "rent", price: 15_000 }] });
  let restore: (() => Promise<void>) | null = null;
  try {
    await signIn(page, owner.email, owner.password);
    restore = await enableDeals(page);
    await page.goto(`/owner/${l.id}/edit`);
    await expect(page.getByTestId("commission-card")).toBeVisible();
    await expect(page.getByTestId("cc-kind").locator("option")).toHaveCount(3);     // % · เดือน · คงที่
    expect(await noHorizontalScroll(page)).toBe(true);
    const a1 = await new AxeBuilder({ page }).include('[data-testid="commission-card"]').analyze();
    expect(a1.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")), JSON.stringify(a1.violations.map((v) => v.id))).toEqual([]);
    await page.goto("/deals");
    await expect(page.getByTestId("deals-empty")).toBeVisible();
    expect(await noHorizontalScroll(page)).toBe(true);
    const a2 = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(a2.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")), JSON.stringify(a2.violations.map((v) => v.id))).toEqual([]);

    await page.context().clearCookies();
    await signIn(page, staff.email, staff.password);
    await page.goto("/admin/deals");
    await expect(page.getByTestId("deal-settings")).toBeVisible();
    await expect(page.getByTestId("deal-legal-note")).toBeVisible();
    expect(await noHorizontalScroll(page)).toBe(true);
    const a3 = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(a3.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")), JSON.stringify(a3.violations.map((v) => v.id))).toEqual([]);

    // ตั้งค่าไม่ถูกช่วง (min > default) ถูกปฏิเสธ ไม่ทำให้ค่าเดิมเสีย
    const { data: before } = await sb.from("deal_settings").select("sale_pct_min, sale_pct_max").eq("id", 1).single();
    await page.getByTestId("set-salePctMin").fill("9");
    await page.getByTestId("set-save").click();
    await expect(page.getByTestId("set-msg")).toBeVisible({ timeout: 20_000 });
    const { data: after } = await sb.from("deal_settings").select("sale_pct_min, sale_pct_max").eq("id", 1).single();
    expect(after).toEqual(before);
  } finally {
    if (restore) await restore();
    await deleteListings([l.id]);
    await Promise.all([owner.cleanup(), staff.cleanup()]);
  }
});
