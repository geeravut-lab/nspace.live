import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTempUser, signIn } from "./helpers";

// ทดสอบกับฐานข้อมูลจริงของ NSpace — รันทีละ project เพื่อไม่ให้ชนกัน
test.describe.configure({ mode: "serial" });

test("non-admin user still gets 404 on admin pages", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const u = await createTempUser({ admin: false });
  try {
    await signIn(page, u.email, u.password);
    const r = await page.goto("/admin");
    expect(r?.status()).toBe(404);
  } finally {
    await u.cleanup();
  }
});

test.setTimeout(120_000);

test("admin can rename the platform, upload a tab icon, toggle listing permission, then revert", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop");
  const u = await createTempUser({ admin: true });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/admin/branding");
    await expect(page.getByTestId("brand-names-form")).toBeVisible();

    // เปลี่ยนชื่อสั้น → ชื่อในแอปเปลี่ยน
    await page.getByTestId("brand-shortName").fill("NSpace QA");
    await page.getByTestId("brand-names-save").click();
    await expect(page.getByTestId("brand-names-form").getByRole("status")).toContainText("บันทึกแล้ว");

    // อัปโหลดไอคอน PNG จัตุรัส 512 → /brand/favicon ให้ 200 พร้อม ETag
    const icon = path.resolve("public/brand/default/icon-512.png");
    await page.getByTestId("brand-favicon-file").setInputFiles(icon);
    await page.getByTestId("brand-favicon-upload").click();
    await expect(page.getByTestId("brand-favicon-state")).toContainText("แอดมินอัปโหลด", { timeout: 20_000 });
    // settings cache ต่อ instance 30 วินาที → มีผลภายในประมาณหนึ่งนาที
    await expect.poll(async () => (await request.get("/brand/favicon", { maxRedirects: 0 })).status(), { timeout: 45_000, intervals: [2_000] }).toBe(200);
    const fav = await request.get("/brand/favicon", { maxRedirects: 0 });
    expect(fav.headers()["etag"]).toMatch(/favicon-\d+/);
    expect(Buffer.from(await fav.body()).equals(readFileSync(icon))).toBe(true);

    // ไฟล์ไม่จัตุรัส → ปฏิเสธพร้อมข้อความ
    await page.getByTestId("brand-favicon-file").setInputFiles(path.resolve("public/brand/default/logo-full-navy.png"));
    await page.getByTestId("brand-favicon-upload").click();
    await expect(page.getByTestId("brand-favicon-card").getByRole("alert")).toContainText(/จัตุรัส|ขนาด|ใหญ่/);

    // คืนค่าเริ่มต้น
    await page.getByTestId("brand-favicon-reset").click();
    await expect(page.getByTestId("brand-favicon-state")).toContainText("ค่าเริ่มต้น", { timeout: 20_000 });
    await page.getByTestId("brand-shortName").fill("NSpace");
    await page.getByTestId("brand-names-save").click();
    await expect(page.getByTestId("brand-names-form").getByRole("status")).toContainText("บันทึกแล้ว");

    // สวิตช์สิทธิ์ลงประกาศของเจ้าของ: ปิด → เปิด
    await page.goto("/admin/flags");
    const sw = page.getByTestId("flag-listing_by_owner");
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false", { timeout: 15_000 });
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
  } finally {
    await u.cleanup();
  }
});

test("settings end clean after admin flows (no stale-cache writes)", async ({}, info) => {
  test.skip(info.project.name !== "desktop");
  const { adminClient } = await import("./helpers");
  const sb = adminClient();
  const { data } = await sb.from("platform_settings").select("brand, flags").eq("id", 1).single();
  expect(data?.brand).toEqual({});
  expect(data?.flags).toEqual({ deals: false });   // ค่าเริ่มต้น: ฟีเจอร์ค่านายหน้า (13-F) ปิดอยู่จนกว่าเจ้าของสั่งเปิด
  const files = await sb.storage.from("brand-assets").list();
  expect(files.data ?? []).toEqual([]);
});
