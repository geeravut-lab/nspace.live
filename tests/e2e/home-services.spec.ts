import { expect, test } from "@playwright/test";
import { noHorizontalScroll } from "./helpers";

test("หน้าแรก: หัวเรื่องไม่ใช้คำว่า \"ดวง\" + ส่วนบริการแสดงกลุ่มและประโยชน์ + ปุ่มไปหน้าบริการทั้งหมด", async ({ page }) => {
  await page.goto("/");
  const h1 = page.locator("h1").first();
  await expect(h1).toContainText("เส้นทางชีวิต");
  await expect(h1).not.toContainText("ดวง");

  const sec = page.getByTestId("home-services");
  await expect(sec).toBeVisible();
  const groups = sec.getByTestId("home-service-group");
  expect(await groups.count()).toBeGreaterThanOrEqual(1);
  // ทุกการ์ดกลุ่มมีชื่อกลุ่ม + ข้อความประโยชน์ (ไม่ใช่คีย์ดิบ) และลิงก์ไปที่หัวข้อกลุ่มในหน้าบริการ
  for (let i = 0; i < await groups.count(); i++) {
    const g = groups.nth(i);
    await expect(g.locator("h3")).not.toHaveText("");
    expect(await g.locator("p").innerText()).not.toMatch(/^h_svc_|^s12_/);
    expect(await g.getAttribute("href")).toMatch(/^\/services#g[1-6]$/);
  }
  expect(await noHorizontalScroll(page)).toBe(true);

  const cta = page.getByTestId("home-services-cta");
  await expect(cta).toHaveAttribute("href", "/services");
  await cta.click();
  await expect(page).toHaveURL(/\/services$/);
  await expect(page.getByTestId("services-page")).toBeVisible();
});

test("หน้าแรก: ส่วนบริการมีครบทั้งอังกฤษและจีน (ไม่มีคีย์ดิบ/ภาษาไทยหลุด)", async ({ browser, baseURL }) => {
  for (const [lang, cta] of [["en", "See all services"], ["zh", "查看全部服务"]] as const) {
    const ctx = await browser.newContext({ baseURL: baseURL!, locale: lang === "zh" ? "zh-CN" : "en-US" });
    await ctx.addCookies([{ name: "ns_lang", value: lang, url: baseURL! }]);
    const p = await ctx.newPage();
    await p.goto("/");
    const sec = p.getByTestId("home-services");
    await expect(sec).toBeVisible();
    await expect(p.getByTestId("home-services-cta")).toContainText(cta);
    const txt = await sec.innerText();
    expect(txt).not.toMatch(/[ก-๙]/);
    expect(txt).not.toMatch(/\bh_svc_|\bs12_group/);
    await ctx.close();
  }
});
