import { expect as baseExpect, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { adminClient, signIn } from "./helpers";

// รอบสลับระหว่าง server action บนเครือข่ายทดสอบใช้ ~5 วินาทีต่อครั้ง (ผ่านพร็อกซี) → เพิ่มเวลารอ ไม่ใช่ลดการตรวจ
export const expect = baseExpect.configure({ timeout: 60_000 });
export const t0 = Date.now();
export const log = (m: string) => console.log(`[+${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
export const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
export const photo = (c: string) => sharp({ create: { width: 640, height: 420, channels: 3, background: c } }).jpeg().toBuffer();
export const file = async (name: string, c = "#9db8a6") => ({ name, mimeType: "image/jpeg", buffer: await photo(c) });
export type SB = ReturnType<typeof adminClient>;

export async function persona(browser: Browser, u: { email: string; password: string }, mobile = false) {
  const ctx = await browser.newContext(mobile ? { locale: "th-TH", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { locale: "th-TH", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page, u.email, u.password);
  return page;
}
export const status = (p: Page, s: string) => expect(p.getByTestId("svc-order")).toHaveAttribute("data-status", s);
export const lastPayment = async (sb: SB, userId: string) => (await sb.from("payments").select("id, status, amount_thb, ref_code, kind, ref_id").eq("user_id", userId).eq("kind", "service").order("created_at", { ascending: false }).limit(1).single()).data!;
export async function paySlip(page: Page, paymentId: string) {
  await page.goto(`/pay/${paymentId}`);
  await page.getByTestId("slip-file").setInputFiles({ name: "slip.jpg", mimeType: "image/jpeg", buffer: await photo("#e8f0ff") });
  const resp = page.waitForResponse((r) => r.url().includes("/slip") && r.request().method() === "POST");
  await page.getByTestId("slip-submit").click();
  const r = await resp;
  if (!r.ok()) console.log("slip upload failed", r.status(), await r.text());
  await expect(page.getByTestId("pay-wait")).toBeVisible();
}
export async function approve(adminPage: Page, ref: string) {
  await adminPage.goto("/admin/payments");
  const item = adminPage.locator(`[data-testid="pay-item"][data-ref="${ref}"]`);
  await item.getByTestId("pay-approve").click();
  await expect(item).toHaveCount(0, { timeout: 60_000 });
}

