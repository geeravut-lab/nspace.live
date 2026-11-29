import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createTempUser, deleteListings, noHorizontalScroll, seedListing } from "./helpers";

test.setTimeout(180_000);

/** จำลอง event ของเซนเซอร์ (alpha → ทิศหัน = 360 − alpha) */
async function feed(page: Page, alpha: number, n = 8) {
  for (let i = 0; i < n; i++) {
    await page.waitForTimeout(100);
    await page.evaluate((a) => {
      const e = new Event("deviceorientationabsolute") as Event & { absolute: boolean; alpha: number };
      e.absolute = true; e.alpha = a;
      window.dispatchEvent(e);
    }, alpha);
  }
}

test("buyer: compass check on the listing page compares the measured direction with the listed one (match / close / off); no sensor → note", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA10 เข็มทิศ", offers: [{ type: "sale", price: 3_000_000 }], extra: { facing_deg: 180 } });
    const none = await seedListing({ ownerId: owner.id, title: "QA10 ไม่มีทิศ", offers: [{ type: "sale", price: 3_000_000 }] });
    ids.push(l.id, none.id);

    await page.goto(`/p/${none.slug}`);
    await expect(page.getByTestId("facing-check")).toHaveCount(0);            // ไม่ประกาศทิศ = ไม่มีส่วนตรวจ

    await page.goto(`/p/${l.slug}`);
    const box = page.getByTestId("facing-check");
    await expect(box).toBeVisible();
    await expect(box.getByTestId("fc-listed")).toContainText("180°");
    await box.getByTestId("fc-start").click();
    await feed(page, 180);                                                      // หันทิศ 180 = ตรง
    await expect(box.getByTestId("fc-reading")).toContainText("180°");
    await expect(box.getByTestId("fc-verdict")).toHaveAttribute("data-verdict", "match");
    await expect(box.getByTestId("luopan-arrow")).toBeAttached();
    await expect(box.getByTestId("cp-code")).toHaveText("S2");                  // 180° = 午 (S2) ป้ายแบบหลอแปน
    await expect(box.getByTestId("cp-deg")).toHaveText("180°");
    await expect(box.getByTestId("cp-stable")).toHaveAttribute("data-stable", "1"); // ค่านิ่งแล้ว
    await expect(box.getByTestId("dial-listed")).toBeAttached();
    // หน้าปัดหมุนตามทิศที่หัน: หัน 180° → จาน (disc) หมุน −180°
    expect(await box.getByTestId("luopan-disc").evaluate((e) => (e as SVGElement).style.transform)).toContain("-180deg");
    expect(await new AxeBuilder({ page }).disableRules(["region"]).analyze().then((r) => r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id))).toEqual([]);

    await box.getByTestId("fc-stop").click();
    await box.getByTestId("fc-start").click();
    await feed(page, 160);                                                      // หันทิศ 200 = ต่าง 20° ใกล้เคียง
    await expect(box.getByTestId("fc-verdict")).toHaveAttribute("data-verdict", "close");
    await box.getByTestId("fc-stop").click();
    await box.getByTestId("fc-start").click();
    await feed(page, 90);                                                       // หันทิศ 270 = ต่าง 90°
    await expect(box.getByTestId("fc-reading")).toContainText("270°");
    await expect(box.getByTestId("fc-verdict")).toHaveAttribute("data-verdict", "off");
    expect(await noHorizontalScroll(page)).toBe(true);

    // เครื่องไม่ส่ง event เลย → แจ้งว่าไม่มีเข็มทิศ (ไม่ค้าง)
    await box.getByTestId("fc-stop").click();
    await box.getByTestId("fc-start").click();
    await expect(box.getByTestId("fc-problem")).toBeVisible({ timeout: 6000 });
  } finally { await deleteListings(ids); await owner.cleanup(); }
});

test("feng shui page has a standalone compass tool (reading stays on the device)", async ({ page }) => {
  await page.goto("/match");
  const tool = page.getByTestId("compass-tool");
  await expect(tool).toBeVisible();
  await tool.getByTestId("ct-start").click();
  await feed(page, 90);
  await expect(tool.getByTestId("ct-reading")).toContainText("270°");
  await tool.getByTestId("ct-stop").click();
  await expect(tool.getByTestId("ct-start")).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
});
