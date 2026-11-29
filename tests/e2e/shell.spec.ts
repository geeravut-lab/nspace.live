import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { noHorizontalScroll } from "./helpers";

const GREEN = "rgb(15, 92, 74)";

test("home renders branded hero without horizontal scroll", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1").first()).toContainText("ค้นหาบ้านที่ใช่");
  expect(await noHorizontalScroll(page)).toBe(true);
  await expect(page).toHaveTitle(/NSpace\.live/);
});

test("favicon, manifest and brand routes are served", async ({ page, request }) => {
  await page.goto("/");
  const icons = await page.locator('link[rel="icon"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(icons.some((h) => h?.includes("favicon"))).toBe(true);
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone");
  // maskable มีเฉพาะเมื่อใช้ไอคอนชุดในตัว (แอดมินอัปโหลดไอคอนเองได้)
  if (!m.icons.some((i: { src: string }) => i.src.startsWith("/brand/favicon"))) {
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  }
  const logo = await request.get("/brand/logo", { maxRedirects: 0 });
  expect([200, 307]).toContain(logo.status());
  const fav = await request.get("/brand/default/favicon.ico");
  expect(fav.status()).toBe(200);
  const sw = await request.get("/sw.js");
  expect(sw.headers()["content-type"]).toContain("javascript");
});

test("mobile: bottom bar highlights the active menu in green", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/");
  const bar = page.getByTestId("bottom-bar");
  await expect(bar).toBeVisible();
  const home = bar.locator('a[aria-current="page"]');
  await expect(home).toHaveCount(1);
  await expect(home).toHaveCSS("background-color", GREEN);
  await bar.getByRole("link", { name: "ค้นหา" }).click();
  await page.waitForURL("**/search");
  await expect(bar.locator('a[aria-current="page"]')).toContainText("ค้นหา");
  await expect(bar.locator('a[aria-current="page"]')).toHaveCSS("background-color", GREEN);
});

test("mobile: More sheet scrolls to the active menu and shows scroll arrows", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/install");
  // หน้าที่อยู่ในแผ่น "เพิ่มเติม" → ปุ่ม "เพิ่มเติม" เป็นสีเขียว
  await expect(page.getByTestId("more-button")).toHaveCSS("background-color", GREEN);
  await page.getByTestId("more-button").click();
  const sheet = page.getByTestId("more-sheet");
  await expect(sheet).toBeVisible();
  const active = sheet.locator('a[aria-current="page"]');
  await expect(active).toContainText("ติดตั้งแอป");
  await expect(active).toHaveCSS("background-color", GREEN);
  await expect(active).toBeInViewport();
  // ยังมีเมนูด้านบนที่มองไม่เห็น → ลูกศรขึ้น
  await expect(page.getByTestId("more-up")).toBeVisible();
  await page.getByTestId("more-up").click();
  await page.waitForTimeout(700);
  await page.getByTestId("more-scroll").evaluate((el) => (el.scrollTop = 0));
  await expect(page.getByTestId("more-down")).toBeVisible();
  await expect(page.getByTestId("more-up")).toBeHidden();
  // ปุ่ม Back ของเครื่องปิดแผ่น และยังอยู่หน้าเดิม
  await page.goBack();
  await expect(sheet).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/install");
});

test("mobile: link inside More sheet navigates and closes the sheet", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/");
  await page.getByTestId("more-button").click();
  await page.getByTestId("more-sheet").getByRole("link", { name: "เครื่องคำนวณ" }).click();
  await page.waitForURL("**/calculators");
  await expect(page.getByTestId("more-sheet")).toBeHidden();
  await page.goBack();
  await page.waitForURL((u) => u.pathname === "/");
});

test("mobile: tapping the already-open page in the More sheet closes the sheet without a stuck busy state", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/calculators");
  await page.getByTestId("more-button").click();
  await page.getByTestId("more-sheet").locator('a[data-active="true"]').click();
  await expect(page.getByTestId("more-sheet")).toBeHidden();
  // ไม่มีม่าน busy และไม่มีข้อความ "ใช้เวลานานกว่าปกติ" ค้างอยู่ (เดิมค้าง 15 วินาที)
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("busy-overlay")).toHaveCount(0);
  await expect(page.getByText(/ใช้เวลานานกว่าปกติ/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/calculators$/);
  // เมนูยังกดไปหน้าอื่นได้ตามปกติ
  await page.getByTestId("more-button").click();
  await page.getByTestId("more-sheet").getByRole("link", { name: "เครื่องคำนวณ" }).first().click();
  await expect(page.getByTestId("more-sheet")).toBeHidden();
});

test("desktop: sidebar shows active item in green", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/install");
  const nav = page.getByTestId("sidebar-nav");
  await expect(nav).toBeVisible();
  const active = nav.locator('a[aria-current="page"]');
  await expect(active).toContainText("ติดตั้งแอป");
  await expect(active).toHaveCSS("background-color", GREEN);
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("busy feedback: clicked link shows spinner state until navigation completes", async ({ page }) => {
  await page.goto("/");
  await page.route("**/owner/new**", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const link = page.locator('main a[href="/owner/new"]').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(link).toHaveAttribute("data-busy", "true");
  await expect(page.getByTestId("busy-overlay")).toBeVisible();
  // กดซ้ำระหว่างรอไม่ได้ (pointer-events: none)
  await expect(link).toHaveCSS("pointer-events", "none");
  await page.waitForURL("**/owner/new");
  await expect(page.locator('[data-busy="true"]')).toHaveCount(0);
  await expect(page.getByTestId("busy-overlay")).toBeHidden();
});

test("language switch to English persists", async ({ page }, info) => {
  await page.goto("/");
  if (info.project.name === "mobile") await page.getByTestId("more-button").click();
  await page.getByRole("button", { name: "English" }).first().click();
  await expect(page.locator("h1").first()).toContainText("Find the right home", { timeout: 15_000 });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.context().clearCookies();
});

test("install page offers install guidance", async ({ page }) => {
  await page.goto("/install");
  await expect(page.getByTestId("install-action")).toBeVisible();
  await expect(page.getByText("เพิ่มไปยังหน้าจอโฮม")).toBeVisible();
  await expect(page.getByTestId("back-link")).toBeVisible();
});

test("admin pages return 404 for visitors", async ({ page }) => {
  const r = await page.goto("/admin/branding");
  expect(r?.status()).toBe(404);
});

test("home has no serious accessibility violations", async ({ page }) => {
  await page.goto("/");
  const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
  const serious = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test("mobile: sign-in and install links inside the More sheet navigate (regression: they used to hang)", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  for (const [name, path] of [["เข้าสู่ระบบ", "/login"], ["ติดตั้งแอป", "/install"]] as const) {
    await page.goto("/");
    await page.getByTestId("more-button").click();
    const sheet = page.getByTestId("more-sheet");
    await sheet.getByRole("link", { name }).last().click();
    await page.waitForURL((u) => u.pathname === path, { timeout: 8000 });
    await expect(sheet).toBeHidden();
    await expect(page.getByText("ใช้เวลานานกว่าปกติ")).toHaveCount(0);
    // ปุ่ม Back กลับหน้าแรกได้ตามปกติ
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/");
  }
});
