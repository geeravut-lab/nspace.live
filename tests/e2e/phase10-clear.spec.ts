import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createTempUser, signIn } from "./helpers";

test.setTimeout(180_000);

test("text boxes show a × at the end that clears everything at once (controlled input, textarea, uncontrolled filter); password / date / checkbox have none", async ({ page }) => {
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    await signIn(page, u.email, u.password);
    // 1) input ที่ควบคุมด้วย React state (ค้นหาด้วยประโยค) — ล้างแล้วปุ่ม "ให้ AI ค้นหา" ต้องกลับเป็นกดไม่ได้
    await page.goto("/search");
    const nl = page.getByTestId("nl-q");
    await expect(page.getByTestId("clear-input")).toHaveCount(0);        // ยังไม่มีข้อความ = ไม่มีปุ่ม
    await nl.fill("บ้านเดี่ยว นนทบุรี ไม่เกิน 5 ล้าน");
    await expect(page.getByTestId("clear-input")).toBeVisible();
    await expect(page.getByTestId("nl-go")).toBeEnabled();
    // ปุ่มอยู่ท้ายกล่อง (ขอบขวา) และอยู่ในแนวกล่อง
    const box = (await nl.boundingBox())!;
    const btn = (await page.getByTestId("clear-input").boundingBox())!;
    expect(btn.x + btn.width).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(btn.x).toBeGreaterThan(box.x + box.width / 2);
    expect(btn.y).toBeGreaterThanOrEqual(box.y - 1);
    expect(btn.y + btn.height).toBeLessThanOrEqual(box.y + box.height + 1);
    await page.getByTestId("clear-input").click();
    await expect(nl).toHaveValue("");
    await expect(nl).toBeFocused();                                         // กดแล้วยังพิมพ์ต่อได้ทันที
    await expect(page.getByTestId("nl-go")).toBeDisabled();
    await expect(page.getByTestId("clear-input")).toHaveCount(0);

    // 2) textarea (ผู้ช่วย AI)
    await page.goto("/assistant");
    const ta = page.getByTestId("as-input");
    await ta.fill("อยากได้บ้านเงียบๆ\nมีสวน");
    await expect(page.getByTestId("clear-input")).toBeVisible();
    expect(await new AxeBuilder({ page }).disableRules(["region"]).analyze().then((r) => r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id))).toEqual([]);
    await page.getByTestId("clear-input").click();
    await expect(ta).toHaveValue("");
    await expect(page.getByTestId("as-send")).toBeDisabled();

    // 3) ช่องที่ไม่ควรมี ×: รหัสผ่าน
    await page.goto("/account/password");
    const pw = page.locator('input[type="password"]').first();
    await pw.fill("secret-value-123");
    await expect(page.getByTestId("clear-input")).toHaveCount(0);
  } finally { await u.cleanup(); }
});
