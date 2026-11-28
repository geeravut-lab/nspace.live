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

test("จำลองการใช้งานจริง 40 รายการ ด้วยผู้ใช้เดโมทุกบทบาท", async ({ browser }) => {
  // ผู้ดูแลระบบ/เจ้าหน้าที่: staff ตรวจรายการชำระได้ (แอดมินเดโมใช้ดูหน้าแอดมิน) — ให้ staff เป็นแอดมินชั่วคราวเฉพาะหน้า payments ไม่ได้ จึงใช้บัญชีแอดมิน
  pages.set("staff", await as(browser, "admin"));

  // ── วงจรประกาศ ──
  await tx(1, "เจ้าของ 1 ส่งประกาศ (ร่าง) ให้ตรวจ", async () => {
    const p = await as(browser, "owner1"); const id = await idOf(L("l24"));
    await p.goto(`/owner/${id}/edit`);
    await p.getByTestId("step-7").click();
    await p.getByTestId("submit-listing").click();
    await p.waitForURL(/\/owner\?submitted=/);
  });
  await tx(2, "ทีมงานอนุมัติประกาศที่ส่งตรวจ → เผยแพร่", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/listings?status=pending_review");
    const item = a.locator(`[data-testid="adm-item"][data-slug="${L("l24")}"]`);
    await item.getByTestId("adm-approve").click();
    await expect.poll(async () => (await sb.from("listings").select("status").eq("slug", L("l24")).single()).data?.status).toBe("published");
  });
  await tx(3, "ทีมงานปฏิเสธประกาศโรงงาน (รูปไม่ครบ) พร้อมเหตุผล", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/listings?status=pending_review");
    const item = a.locator(`[data-testid="adm-item"][data-slug="${L("l22")}"]`);
    await item.getByTestId("adm-reject").click();
    await item.getByTestId("adm-reason").fill("ภาพถ่ายไม่ครบ กรุณาเพิ่มรูปทรัพย์อย่างน้อย 3 รูป");
    await item.getByTestId("adm-reject-confirm").click();
    await expect.poll(async () => (await sb.from("listings").select("status").eq("slug", L("l22")).single()).data?.status).toBe("rejected");
  });
  await tx(4, "ทีมงานตรวจใบอนุญาตโรงแรมของพูลวิลล่าภูเก็ต (เช่าระยะสั้น)", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/listings?status=published");
    const item = a.locator(`[data-testid="adm-item"][data-slug="${L("l11")}"]`);
    await item.getByTestId("license-ok").click();
    await expect(item.getByTestId("adm-license")).toContainText("ตรวจแล้ว");
  });
  await tx(5, "นายหน้า 2 ส่งเอกสารยืนยันตัวตนนายหน้า", async () => {
    const p = await as(browser, "agent2"); await p.goto("/verify");
    await p.getByTestId("vf-start-agent").click();
    await p.getByTestId("vf-file").setInputFiles({ name: "agent.png", mimeType: "image/png", buffer: await png() });
    await expect(p.getByTestId("vf-doc-count")).toHaveText("1");
    await p.getByTestId("vf-submit").click();
    await expect(p.getByTestId("verification")).toHaveAttribute("data-status", "pending");
  });
  await tx(6, "ทีมงานตรวจและยืนยันนายหน้า 2", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/trust");
    await a.getByTestId("q-verify").first().click();
    await expect.poll(async () => (await sb.from("verifications").select("status").eq("user_id", await uid("agent2")).eq("subject", "agent").single()).data?.status).toBe("verified");
  });

  // ── ผู้ซื้อ ↔ เจ้าของ ──
  await tx(7, "ผู้ซื้อ 1 บันทึกบ้านลาดพร้าวเป็นรายการโปรด", async () => {
    const p = await as(browser, "buyer1"); await p.goto(`/p/${L("l03")}`);
    await p.getByTestId("favorite").first().click();
    await expect.poll(async () => (await sb.from("favorites").select("listing_id").eq("user_id", await uid("buyer1")).eq("listing_id", await idOf(L("l03")))).data?.length).toBe(1);
  });
  await tx(8, "ผู้ซื้อ 1 ทักแชตเจ้าของบ้านปากเกร็ด", async () => {
    const p = await as(browser, "buyer1"); await p.goto(`/p/${L("l01")}`);
    await p.getByTestId("ct-message").fill("สนใจบ้านหลังนี้ค่ะ ขอทราบว่าราคาต่อรองได้ไหม และเข้าชมได้วันไหนบ้าง");
    await p.getByTestId("ct-send").click();
    await expect(p.getByTestId("ct-open-messages")).toBeVisible();
  });
  await tx(9, "เจ้าของ 1 ตอบแชตผู้ซื้อ", async () => {
    const o = await as(browser, "owner1"); await o.goto("/messages");
    await o.getByTestId("conv-item").first().click();
    await o.getByTestId("chat-input").fill("ยินดีครับ ต่อรองได้เล็กน้อย เข้าชมได้เสาร์-อาทิตย์ครับ");
    await o.getByTestId("chat-send").click();
    await expect(o.getByTestId("msg")).toHaveCount(2);
  });
  await tx(10, "ผู้ซื้อ 1 ขอนัดชมบ้าน (ที่ทรัพย์)", async () => {
    const p = await as(browser, "buyer1"); await p.goto(`/p/${L("l01")}`);
    await p.getByTestId("ct-tab-view").click();
    await p.getByTestId("ct-view-when").fill(inDays(3));
    await p.getByTestId("ct-view-submit").click();
    await expect(p.getByTestId("ct-ok")).toBeVisible();
  });
  await tx(11, "เจ้าของ 1 ยืนยันนัดชม", async () => {
    const o = await as(browser, "owner1"); await o.goto("/viewings");
    await o.getByTestId("vw-confirm").first().click();
    await expect(o.getByTestId("viewing").first()).toHaveAttribute("data-status", "confirmed");
  });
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
  await tx(14, "ผู้ซื้อ 1 เสนอราคา 4,100,000 บาท", async () => {
    const p = await as(browser, "buyer1"); await p.goto(`/p/${L("l01")}`);
    await p.getByTestId("ct-tab-offer").click();
    await p.getByTestId("ct-offer-amount").fill("4100000");
    await p.getByTestId("ct-offer-submit").click();
    await expect(p.getByTestId("ct-ok")).toBeVisible();
  });
  await tx(15, "เจ้าของ 1 เสนอกลับ 4,200,000 บาท", async () => {
    const o = await as(browser, "owner1"); await o.goto("/owner/leads");
    await o.getByTestId("offer-counter-input").first().fill("4200000");
    await o.getByTestId("offer-counter").first().click();
    await expect.poll(async () => (await sb.from("price_offers").select("status").eq("listing_id", await idOf(L("l01"))).single()).data?.status).toBe("countered");
  });
  await tx(16, "ผู้ซื้อ 1 ตอบรับข้อเสนอกลับ", async () => {
    const p = await as(browser, "buyer1"); await p.goto("/offers");
    await p.getByTestId("of-accept-counter").first().click();
    await expect.poll(async () => (await sb.from("price_offers").select("status").eq("listing_id", await idOf(L("l01"))).single()).data?.status).toBe("accepted");
  });
  await tx(17, "เจ้าของ 1 ปิดลีดเป็น 'ได้ดีล'", async () => {
    const o = await as(browser, "owner1"); await o.goto("/owner/leads");
    await o.getByTestId("lead-stage").first().selectOption("won");
    await o.getByTestId("lead-save").first().click();
    await expect.poll(async () => (await sb.from("leads").select("stage").eq("listing_id", await idOf(L("l01"))).single()).data?.stage).toBe("won");
  });
  await tx(18, "ผู้ซื้อ 2 ทักแชตเจ้าของคอนโดริมแม่น้ำ", async () => {
    const p = await as(browser, "buyer2"); await p.goto(`/p/${L("l06")}`);
    await p.getByTestId("ct-message").fill("สนใจคอนโดชั้น 28 ค่ะ ค่าส่วนกลางรวมอะไรบ้าง");
    await p.getByTestId("ct-send").click();
    await expect(p.getByTestId("ct-open-messages")).toBeVisible();
  });
  await tx(19, "ผู้ซื้อ 2 ขอนัดชมคอนโดแบบวิดีโอคอล", async () => {
    const p = await as(browser, "buyer2"); await p.goto(`/p/${L("l06")}`);
    await p.getByTestId("ct-tab-view").click();
    await p.getByTestId("ct-view-kind").selectOption("video");
    await p.getByTestId("ct-view-when").fill(inDays(2));
    await p.getByTestId("ct-view-submit").click();
    await expect(p.getByTestId("ct-ok")).toBeVisible();
  });
  await tx(20, "เจ้าของ 2 ยืนยันนัดวิดีโอคอลพร้อมลิงก์ห้อง", async () => {
    const o = await as(browser, "owner2"); await o.goto("/viewings");
    await o.getByTestId("vw-video-url").first().fill("https://meet.example.com/nspace-demo-room");
    await o.getByTestId("vw-confirm").first().click();
    await expect(o.getByTestId("viewing").first()).toHaveAttribute("data-status", "confirmed");
  });
  await tx(21, "ผู้ซื้อ 3 รายงานประกาศที่น่าสงสัย", async () => {
    const p = await as(browser, "buyer3"); await p.goto(`/p/${L("l19")}`);
    await p.getByTestId("ct-tab-report").click();
    await p.getByTestId("ct-report-reason").selectOption("fraud");
    await p.getByTestId("ct-report-submit").click();
    await expect(p.getByTestId("ct-ok")).toBeVisible();
  });
  await tx(22, "ทีมงานตรวจรายงานประกาศ (ไม่พบความผิด → ยกเลิกเรื่อง)", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/trust");
    await a.getByTestId("tab-reports").click();
    await a.getByTestId("q-report-note").first().fill("ตรวจแล้วข้อมูลตรงกับเอกสาร");
    await a.getByTestId("q-report-dismiss").first().click();
    await expect(a.getByTestId("q-report")).toHaveCount(0);
  });

  // ── เช่า: สัญญา · ใบแจ้งหนี้ · ซ่อม ──
  await tx(23, "ผู้เช่า 1 ทักแชตทาวน์โฮมให้เช่า", async () => {
    const p = await as(browser, "tenant1"); await p.goto(`/p/${L("l04")}`);
    await p.getByTestId("ct-message").fill("สนใจเช่าทาวน์โฮมค่ะ ย้ายเข้าต้นเดือนหน้าได้ไหม");
    await p.getByTestId("ct-send").click();
    await expect(p.getByTestId("ct-open-messages")).toBeVisible();
  });
  let contractId = "";
  await tx(24, "เจ้าของ 2 ร่างสัญญาเช่า 12 เดือน", async () => {
    const o = await as(browser, "owner2"); await o.goto(`/contracts/new?listing=${await idOf(L("l04"))}`);
    await o.getByTestId("ct-rent").fill("28000"); await o.getByTestId("ct-deposit").fill("56000");
    await o.getByTestId("ct-start").fill(inDays(2).slice(0, 10)); await o.getByTestId("ct-end").fill(inDays(366).slice(0, 10));
    await o.getByTestId("ct-create").click();
    await o.waitForURL(/\/contracts\/[0-9a-f-]{36}$/); contractId = o.url().split("/").pop()!;
  });
  await tx(25, "เจ้าของ 2 ลงนามและส่งสัญญาให้ผู้เช่า", async () => {
    const o = await as(browser, "owner2"); await o.goto(`/contracts/${contractId}`);
    await o.getByTestId("ct-sign-name").fill("มาลี เจ้าของทรัพย์");
    await o.getByTestId("ct-send").click();
    await expect(o.getByTestId("contract-status")).toContainText("รอผู้เช่า");
  });
  await tx(26, "ผู้เช่า 1 ลงนามสัญญา (e-sign)", async () => {
    const p = await as(browser, "tenant1"); await p.goto(`/contracts/${contractId}`);
    await p.getByTestId("ct-sign-name").fill("ปริญญา ผู้เช่าบ้าน");
    await p.getByTestId("ct-sign").click();
    await expect(p.getByTestId("contract-status")).toContainText("ลงนามแล้ว");
  });
  await tx(27, "เจ้าของ 2 ออกใบแจ้งหนี้ค่าเช่ารายเดือน", async () => {
    const o = await as(browser, "owner2"); await o.goto(`/contracts/${contractId}`);
    await o.getByTestId("ct-issue").click();
    await expect(o.getByTestId("invoice-row").first()).toBeVisible();
  });
  await tx(28, "ผู้เช่า 1 ชำระค่าเช่างวดแรกด้วย PromptPay + สลิป", async () => {
    const p = await as(browser, "tenant1"); await p.goto(`/contracts/${contractId}`);
    await p.getByTestId("invoice-pay").first().click();
    await p.waitForURL(/\/pay\//); await uploadSlip(p);
  });
  await tx(29, "ทีมงานตรวจสลิปค่าเช่า → อนุมัติ", async () => { await approvePayment(browser, await payRef("tenant1", "rent")); });
  await tx(30, "ผู้เช่า 1 แจ้งซ่อมก๊อกน้ำรั่ว", async () => {
    const p = await as(browser, "tenant1"); await p.goto(`/contracts/${contractId}`);
    await p.getByTestId("repair-title").fill("ก๊อกน้ำห้องน้ำชั้น 2 รั่ว");
    await p.getByTestId("repair-detail").fill("น้ำหยดตลอดเวลา ขอให้ช่างมาตรวจ");
    await p.getByTestId("repair-submit").click();
    await expect(p.getByTestId("repair-row")).toHaveCount(1);
  });
  await tx(31, "เจ้าของ 2 ปิดงานซ่อมพร้อมบันทึกค่าใช้จ่าย 800 บาท", async () => {
    const o = await as(browser, "owner2"); await o.goto(`/contracts/${contractId}`);
    await o.getByTestId("repair-cost").fill("800");
    await o.getByTestId("repair-resolve").click();
    await expect(o.locator('[data-testid="repair-row"][data-status="resolved"]')).toHaveCount(1);
  });

  // ── รายได้แพลตฟอร์ม ──
  await tx(32, "เจ้าของ 1 สั่งโปรโมตบ้านคลอง 4 (Boost 7 วัน) ชำระด้วย QR", async () => {
    const o = await as(browser, "owner1"); await o.goto("/owner");
    await o.locator(`[data-testid="owner-item"][data-slug="${L("l02")}"]`).getByTestId("boost-go").click();
    await o.waitForURL(/\/pay\//); await uploadSlip(o);
  });
  await tx(33, "ทีมงานอนุมัติสลิป Boost → ประกาศขึ้นก่อน + ป้ายแนะนำ", async () => {
    await approvePayment(browser, await payRef("owner1", "boost"));
    await expect.poll(async () => (await sb.from("listings").select("boost_until").eq("slug", L("l02")).single()).data?.boost_until).not.toBeNull();
  });
  await tx(34, "นายหน้า 1 สมัครแพ็กเกจ Pro (2,990 บาท/เดือน)", async () => {
    const p = await as(browser, "agent1"); await p.goto("/plans");
    await p.getByTestId("plan-buy-agent_pro").click();
    await p.waitForURL(/\/pay\//); await uploadSlip(p);
  });
  await tx(35, "ทีมงานอนุมัติแพ็กเกจ Pro → ได้เครดิต Boost + Off-market", async () => {
    await approvePayment(browser, await payRef("agent1", "plan"));
    await expect.poll(async () => (await sb.from("subscriptions").select("status").eq("user_id", await uid("agent1")).single()).data?.status).toBe("active");
  });
  await tx(36, "นายหน้า 1 ใช้เครดิตแพ็กเกจ Boost พูลวิลล่าหัวหิน (ไม่ต้องจ่ายเพิ่ม)", async () => {
    const p = await as(browser, "agent1"); await p.goto("/owner");
    await p.locator(`[data-testid="owner-item"][data-slug="${L("l12")}"]`).getByTestId("boost-go").click();
    await expect.poll(async () => (await sb.from("listings").select("boost_until").eq("slug", L("l12")).single()).data?.boost_until).not.toBeNull();
  });
  await tx(37, "ผู้ซื้อ 2 ปลดล็อกรายงานฮวงจุ้ยฉบับเต็มของพูลวิลล่าภูเก็ต (จ่าย)", async () => {
    const p = await as(browser, "buyer2"); await p.goto(`/p/${L("l11")}/fengshui`);
    await p.getByTestId("report-unlock").click();
    await p.waitForURL(/\/pay\//); await uploadSlip(p);
  });
  await tx(38, "ทีมงานอนุมัติ → ผู้ซื้อ 2 เปิดรายงานเต็มได้", async () => {
    await approvePayment(browser, await payRef("buyer2", "fs_report"));
    const p = await as(browser, "buyer2"); await p.goto(`/p/${L("l11")}/fengshui`);
    await expect(p.getByTestId("fs-report-score")).toBeVisible();
  });

  // ── ซินแส · ไลฟ์ ──
  await tx(39, "ซินแส 1 สมัครเป็นผู้เชี่ยวชาญ", async () => {
    const p = await as(browser, "expert1"); await p.goto("/expert");
    await p.getByTestId("ex-headline").fill("ซินแสวิเคราะห์บ้าน ฮวงจุ้ย และฤกษ์ 20 ปี");
    await p.getByTestId("ex-bio").fill("เชี่ยวชาญฮวงจุ้ยบ้านพักอาศัยและคอนโด วิเคราะห์ทิศ ดาวเหิน และแนะนำการจัดวาง");
    await p.getByTestId("ex-sp-residential").check(); await p.getByTestId("ex-sp-condo").check();
    await p.getByTestId("ex-fee").fill("1500");
    await p.getByTestId("ex-save").click();
    await expect(p.getByTestId("ex-ok")).toBeVisible();
  });
  await tx(40, "ทีมงานอนุมัติโปรไฟล์ซินแส 1", async () => {
    const a = await as(browser, "admin"); await a.goto("/admin/experts");
    await a.locator('[data-testid="expert-item"][data-status="pending"]').getByTestId("expert-approve").first().click();
    await expect.poll(async () => (await sb.from("experts").select("status").eq("user_id", await uid("expert1")).single()).data?.status).toBe("approved");
  });
  await tx(41, "ผู้ซื้อ 2 จองปรึกษาซินแส 1 (ออนไลน์) และชำระ", async () => {
    const p = await as(browser, "buyer2"); await p.goto(`/experts/${await uid("expert1")}`);
    await p.getByTestId("book-when").fill(inDays(5));
    await p.getByTestId("book-submit").click();
    await p.waitForURL(/\/pay\//); await uploadSlip(p);
  });
  await tx(42, "ทีมงานอนุมัติสลิปค่าปรึกษา → นัดยืนยัน", async () => { await approvePayment(browser, await payRef("buyer2", "expert")); });
  await tx(43, "เจ้าของ 3 จัดตารางไลฟ์พาชมพูลวิลล่ากะทู้", async () => {
    const o = await as(browser, "owner3"); await o.goto("/owner/live");
    await o.getByTestId("lv-title").fill("พาชมพูลวิลล่ากะทู้ สำหรับถ่ายทำ/อีเวนต์");
    await o.getByTestId("lv-when").fill(inDays(4));
    await o.getByTestId("lv-platform").selectOption("tiktok");
    await o.getByTestId("lv-url").fill("https://www.tiktok.com/@nspace.demo/live");
    await o.getByTestId("lv-save").click();
    await expect(o.getByTestId("lv-ok")).toBeVisible();
  });

  const ok = log.filter((l) => l.ok).length;
  writeFileSync("demo-log.json", JSON.stringify({ at: new Date().toISOString(), ok, total: log.length, log }, null, 2));
  console.log(`DEMO SUMMARY: ${ok}/${log.length} transactions ok`);
  expect(ok).toBeGreaterThanOrEqual(37);
});
