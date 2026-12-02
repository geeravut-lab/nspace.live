import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(300_000);

test("listing page offers services that fit the listing, and the request form is pre-filled from it", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const visitor = await createTempUser({ admin: false, roles: ["customer"] });
  const ids: string[] = [];
  try {
    const sale = await seedListing({ ownerId: owner.id, title: "QA services sale", type: "house", extra: { project_name: "หมู่บ้านทดสอบบริการ" } });
    const rent = await seedListing({ ownerId: owner.id, title: "QA services rent", type: "condo", offers: [{ type: "rent", price: 15000 }] });
    const draft = await seedListing({ ownerId: owner.id, title: "QA services draft", status: "draft" });
    ids.push(sale.id, rent.id, draft.id);

    // ผู้ซื้อ: บริการที่เปิดอยู่มาก่อน (ลิงก์ได้) ที่ยังไม่เปิดเป็น "เร็วๆ นี้" (ไม่ใช่ลิงก์) — สูงสุด 4 รายการ
    await page.goto(`/p/${sale.slug}`);
    const box = page.getByTestId("listing-services");
    await expect(box).toBeVisible();
    const items = box.getByTestId("ls-item");
    expect(await items.count()).toBeLessThanOrEqual(4);
    expect(await items.count()).toBeGreaterThan(0);
    const active = box.locator('[data-testid="ls-item"][data-active="1"]');
    const soon = box.locator('[data-testid="ls-item"][data-active="0"]');
    for (const el of await soon.all()) expect(await el.evaluate((n) => n.tagName)).not.toBe("A");
    const firstSoon = await soon.count() ? await soon.first().elementHandle() : null;
    if (firstSoon) { const firstActiveIdx = await items.evaluateAll((els) => els.findIndex((e) => e.getAttribute("data-active") === "1")); const firstSoonIdx = await items.evaluateAll((els) => els.findIndex((e) => e.getAttribute("data-active") === "0")); if (firstActiveIdx >= 0) expect(firstActiveIdx).toBeLessThan(firstSoonIdx); }
    await expect(box.getByTestId("ls-all")).toHaveAttribute("href", "/services");

    // กดบริการที่เปิดอยู่ → ฟอร์มขอบริการพร้อมข้อมูลจากทรัพย์
    await signIn(page, visitor.email, visitor.password);
    await page.goto(`/p/${sale.slug}`);
    const go = page.locator('[data-testid="listing-services"] [data-testid="ls-item"][data-active="1"]').first();
    await expect(go).toBeVisible();
    const code = await go.getAttribute("data-code");
    await go.click();
    await page.waitForURL(new RegExp(`/services/${code}\\?listing=${sale.id}`));
    await expect(page.getByTestId("svc-req-from-listing")).toContainText("QA services sale");
    await expect(page.getByTestId("svc-req-address")).toHaveValue(/หมู่บ้านทดสอบบริการ/);
    await expect(page.getByTestId("svc-req-province")).toHaveValue("nonthaburi");

    // ผู้เช่า (ประกาศเช่า): เสนอบริการย้ายเข้า ไม่ใช่ตรวจก่อนซื้อ — ตั้งสถานะ "ย้ายบ้าน" เองชั่วคราว (สาธารณะ/ปิดอยู่ = เร็วๆ นี้)
    const mv = (await adminClient().from("service_types").select("active, audience").eq("code", "moving").single()).data!;
    await adminClient().from("service_types").update({ active: false, audience: "public" }).eq("code", "moving");
    try {
      await page.goto(`/p/${rent.slug}`);
      const codes = await page.getByTestId("listing-services").getByTestId("ls-item").evaluateAll((els) => els.map((e) => e.getAttribute("data-code")));
      expect(codes).toContain("moving");
      expect(codes).not.toContain("inspect_property");
    } finally { await adminClient().from("service_types").update({ active: mv.active, audience: mv.audience }).eq("code", "moving"); }

    // ประกาศที่ยังไม่เผยแพร่ ไม่ใช่ของตัวเอง → ไม่เติมข้อมูลจากทรัพย์ (ไม่รั่วข้อมูล)
    await page.goto(`/services/renovation?listing=${draft.id}`);
    await expect(page.getByTestId("svc-request-form")).toBeVisible();
    await expect(page.getByTestId("svc-req-from-listing")).toHaveCount(0);

    // เจ้าของเห็นบริการสำหรับเจ้าของทรัพย์
    await page.context().clearCookies();
    await signIn(page, owner.email, owner.password);
    await page.goto(`/p/${sale.slug}`);
    const ownerCodes = await page.getByTestId("listing-services").getByTestId("ls-item").evaluateAll((els) => els.map((e) => e.getAttribute("data-code")));
    expect(ownerCodes.some((c) => ["renovation", "landscape", "photo_drone", "staging", "presale_makeover", "rental_mgmt"].includes(c ?? ""))).toBe(true);
    expect(ownerCodes).not.toContain("inspect_property");   // เจ้าของไม่ต้องตรวจก่อนซื้อทรัพย์ตัวเอง
    await page.goto(`/services/renovation?listing=${draft.id}`);   // ของตัวเอง (ฉบับร่าง) เติมได้
    await expect(page.getByTestId("svc-req-from-listing")).toBeVisible();

    expect(await noHorizontalScroll(page)).toBe(true);
    await page.goto(`/p/${sale.slug}`);
    const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);
    void active; void adminClient;
  } finally { await deleteListings(ids); await owner.cleanup(); await visitor.cleanup(); }
});
