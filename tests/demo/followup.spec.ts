// จำลองการใช้งานจริงด้วยผู้ใช้เดโมทุกบทบาท (ผ่านหน้าจอจริง → ได้ข้อมูล/transaction จริงในระบบ)
// ผลสรุปเขียนที่ demo-log.json — ลบข้อมูลก่อน go-live: node scripts/demo/purge.mjs --yes
import { expect, test, type Browser, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const PW = process.env.DEMO_PASSWORD ?? "";
const emailOf = (k: string) => `demo.${k}@demo.nspace.live`;
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const png = () => sharp({ create: { width: 320, height: 200, channels: 3, background: "#e8e0cf" } }).png().toBuffer();
const slipBuf = () => sharp({ create: { width: 360, height: 640, channels: 3, background: "#eaf3ff" } }).webp().toBuffer();
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const pages = new Map<string, Page>();
async function as(browser: Browser, k: string): Promise<Page> {
  const have = pages.get(k);
  if (have) return have;
  const ctx = await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByTestId("login-email").fill(emailOf(k));
  await page.getByTestId("login-password").fill(PW);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  pages.set(k, page);
  return page;
}
const idOf = async (slug: string) => (await sb.from("listings").select("id").eq("slug", slug).single()).data!.id as string;
let userMap: Record<string, string> | null = null;
const uid = async (k: string) => {
  if (!userMap) { const { data } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 }); userMap = Object.fromEntries(data.users.filter((u) => (u.email ?? "").endsWith("@demo.nspace.live")).map((u) => [u.email!.replace("demo.", "").split("@")[0], u.id])); }
  return userMap[k];
};

const log: { n: number; label: string; ok: boolean; ms: number; err?: string }[] = [];
async function tx(n: number, label: string, fn: () => Promise<void>) {
  const t0 = Date.now();
  try { await fn(); log.push({ n, label, ok: true, ms: Date.now() - t0 }); console.log(`T${String(n).padStart(2, "0")} ✓ ${label}`); }
  catch (e) { const err = String((e as Error).message).split("\n")[0].slice(0, 200); log.push({ n, label, ok: false, ms: Date.now() - t0, err }); console.log(`T${String(n).padStart(2, "0")} ✘ ${label} — ${err}`); }
}
async function uploadSlip(page: Page) {
  await page.getByTestId("slip-file").setInputFiles({ name: "slip.webp", mimeType: "image/webp", buffer: await slipBuf() });
  await page.getByTestId("slip-submit").click();
  await expect(page.getByTestId("pay-wait")).toBeVisible();
}
async function payRef(userKey: string, kind: string) {
  const id = await uid(userKey);
  return (await sb.from("payments").select("ref_code").eq("user_id", id).eq("kind", kind).eq("status", "awaiting_review").order("created_at", { ascending: false }).limit(1).single()).data!.ref_code as string;
}
async function approvePayment(browser: Browser, ref: string) {
  const a = await as(browser, "staff");
  await a.goto("/admin/payments");
  const item = a.locator(`[data-testid="pay-item"][data-ref="${ref}"]`);
  await item.getByTestId("pay-approve").click();
  await expect(item).toHaveCount(0);
}
const L = (k: string) => `demo-${k}`;

test("ต่อเนื่อง: ปิดนัดชม + รีวิว + ซินแสจบนัดและรับรีวิว", async ({ browser }) => {
  // เวลาผ่านไป: นัดชมที่ยืนยันแล้วถึงกำหนด (ปรับเวลานัดให้เป็นเมื่อวาน — จำลองว่าเจ้าของพาชมเสร็จแล้ว)
  const l01 = await idOf(L("l01"));
  await sb.from("viewings").update({ starts_at: new Date(Date.now() - 20 * 3600_000).toISOString() }).eq("listing_id", l01).eq("status", "confirmed");
  await tx(12, "เจ้าของ 1 ปิดนัดชม (ชมแล้ว)", async () => {
    const o = await as(browser, "owner1"); await o.goto("/viewings");
    await o.getByTestId("vw-complete").first().click();
    await expect(o.getByTestId("viewing").first()).toHaveAttribute("data-status", "completed");
  });
  await tx(13, "ผู้ซื้อ 1 รีวิวหลังชมบ้านจริง (5 ดาว)", async () => {
    const p = await as(browser, "buyer1"); await p.goto("/viewings");
    await p.getByTestId("star-5").click();
    await p.getByTestId("review-comment").fill("เจ้าของสุภาพ บ้านตรงตามภาพ เดินทางสะดวก");
    await p.getByTestId("review-submit").click();
    await expect(p.getByTestId("vw-reviewed")).toBeVisible();
  });
  await tx(44, "ซินแส 1 จบนัดปรึกษา", async () => {
    const p = await as(browser, "expert1"); await p.goto("/expert");
    await p.getByTestId("consult-complete").first().click();
    await expect.poll(async () => (await sb.from("consultations").select("status").eq("expert_id", await uid("expert1")).single()).data?.status).toBe("completed");
  });
  await tx(45, "ผู้ซื้อ 2 รีวิวซินแส (5 ดาว)", async () => {
    const p = await as(browser, "buyer2"); await p.goto(`/experts/${await uid("expert1")}`);
    await p.getByTestId("expert-comment").fill("อธิบายละเอียด ให้คำแนะนำปรับบ้านใช้ได้จริง");
    await p.getByTestId("expert-review-send").click();
    await expect.poll(async () => (await sb.from("consultations").select("rating").eq("expert_id", await uid("expert1")).single()).data?.rating).toBe(5);
  });
  const ok = log.filter((l) => l.ok).length;
  writeFileSync("demo-log-2.json", JSON.stringify({ at: new Date().toISOString(), ok, total: log.length, log }, null, 2));
  console.log(`DEMO SUMMARY 2: ${ok}/${log.length}`);
  expect(ok).toBe(log.length);
});
