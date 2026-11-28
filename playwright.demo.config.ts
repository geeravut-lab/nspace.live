// รันเฉพาะตอนจำลองการใช้งานเดโมบน production:  E2E_BASE_URL=https://nspace.live npx playwright test -c playwright.demo.config.ts
// (ไม่มี globalSetup/teardown ของชุดทดสอบปกติ — ห้ามลบข้อมูลเดโม)
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/demo",
  timeout: 1_200_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "https://nspace.live", trace: "off", locale: "th-TH", viewport: { width: 1280, height: 800 }, actionTimeout: 30_000 },
});
