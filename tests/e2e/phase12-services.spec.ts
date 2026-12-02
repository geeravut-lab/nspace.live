import { createHash } from "node:crypto";
import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { adminClient, createTempUser, signIn } from "./helpers";

// รอบสลับระหว่าง server action บนเครือข่ายทดสอบใช้ ~5 วินาทีต่อครั้ง (ผ่านพร็อกซี) → เพิ่มเวลารอ ไม่ใช่ลดการตรวจ
const expect = baseExpect.configure({ timeout: 60_000 });
test.use({ actionTimeout: 45_000 });
test.setTimeout(1_500_000);
const shots: Page[] = [];
const t0 = Date.now();
const log = (m: string) => console.log(`[+${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const bkkToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const photo = (c: string) => sharp({ create: { width: 640, height: 420, channels: 3, background: c } }).jpeg().toBuffer();
const file = async (name: string, c = "#9db8a6") => ({ name, mimeType: "image/jpeg", buffer: await photo(c) });
type SB = ReturnType<typeof adminClient>;

async function persona(browser: Browser, u: { email: string; password: string }) {
  const ctx = await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  shots.push(page);
  await signIn(page, u.email, u.password);
  return page;
}
const status = (p: Page, s: string) => expect(p.getByTestId("svc-order")).toHaveAttribute("data-status", s);
const reloadTo = async (p: Page, s: string) => { await expect.poll(async () => { await p.reload(); return p.getByTestId("svc-order").getAttribute("data-status"); }, { timeout: 60_000 }).toBe(s); };
const lastPayment = async (sb: SB, userId: string) => (await sb.from("payments").select("id, status, amount_thb, ref_code, kind, ref_id").eq("user_id", userId).eq("kind", "service").order("created_at", { ascending: false }).limit(1).single()).data!;

async function paySlip(page: Page, paymentId: string) {
  await page.goto(`/pay/${paymentId}`);
  await page.getByTestId("slip-file").setInputFiles({ name: "slip.jpg", mimeType: "image/jpeg", buffer: await photo("#e8f0ff") });
  await page.getByTestId("slip-submit").click();
  await expect(page.getByTestId("pay-wait")).toBeVisible();
}
async function approve(adminPage: Page, ref: string) {
  await adminPage.goto("/admin/payments");
  const item = adminPage.locator(`[data-testid="pay-item"][data-ref="${ref}"]`);
  await item.getByTestId("pay-approve").click();
  await expect(item).toHaveCount(0, { timeout: 60_000 });
}

test("services: request → match → survey → quote → contract → deposit → daily logs with photos → changes → handover → inspection → rework → sign-off → retention → warranty → review", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const provUser = await createTempUser({ admin: false, roles: ["customer", "provider"] });
  const other = await createTempUser({ admin: false, roles: ["customer"] });
  let orderId = "";
  try {
    const ins = await sb.from("service_providers").insert({ owner_user: provUser.id, name: "QA ทีมช่างทดสอบ", kind: "team", status: "approved", provinces: ["nonthaburi"], service_codes: ["renovation", "landscape", "land_fill"], reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");
    expect(ins.error).toBeNull();
    const providerId = ins.data![0].id as string;

    const cp = await persona(browser, cust);
    const pp = await persona(browser, provUser);
    const ap = await persona(browser, admin);

    // ───────── แคตตาล็อก ─────────
    log('แคตตาล็อก');
    await cp.goto("/services");
    await expect(cp.getByTestId("svc-card").first()).toBeVisible();
    for (const code of ["renovation", "landscape", "land_fill"]) await expect(cp.locator(`[data-testid="svc-card"][data-code="${code}"]`)).toBeVisible();
    // บริการที่ปิดอยู่ (และเป็นสาธารณะ) = "เร็วๆ นี้" ไม่ใช่ลิงก์ — ตั้งสถานะเองชั่วคราว เพราะแค็ตตาล็อกจริงมีข้อมูลทดลองที่เปิดอยู่
    const taxOrig = (await sb.from("service_types").select("active, audience").eq("code", "tax_advice").single()).data!;
    await sb.from("service_types").update({ active: false, audience: "public" }).eq("code", "tax_advice");
    try {
      await cp.goto("/services");
      await expect(cp.locator('[data-testid="svc-card-soon"][data-code="tax_advice"]')).toBeVisible();
      await expect(cp.locator('a[href="/services/tax_advice"]')).toHaveCount(0);
      await cp.goto("/services/tax_advice");
      await expect(cp.getByTestId("svc-soon")).toBeVisible();
    } finally { await sb.from("service_types").update({ active: taxOrig.active, audience: taxOrig.audience }).eq("code", "tax_advice"); }
    await cp.goto("/services/renovation");

    // ───────── ขอบริการ ─────────
    log('ขอบริการ');
    await cp.getByTestId("svc-req-title").fill("QA รีโนเวตห้องน้ำคอนโด");
    await cp.getByTestId("svc-req-desc").fill("รื้อกระเบื้องเก่า กันซึมใหม่ ปูกระเบื้อง ทาสี");
    await cp.getByTestId("svc-req-address").fill("คอนโดทดสอบ ห้อง 12A");
    await cp.getByTestId("svc-req-province").selectOption("nonthaburi");
    await cp.getByTestId("svc-req-area").fill("35");
    await cp.getByTestId("svc-req-bmin").fill("100000");
    await cp.getByTestId("svc-req-bmax").fill("50000");              // ต่ำสุด > สูงสุด → ปฏิเสธ
    await cp.getByTestId("svc-req-submit").click();
    await expect(cp.getByTestId("svc-err")).toBeVisible();
    await cp.getByTestId("svc-req-bmax").fill("250000");
    await cp.getByTestId("svc-req-submit").click();
    await cp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/);
    orderId = cp.url().split("/").pop()!;
    await status(cp, "requested");
    await expect(cp.getByTestId("svc-next")).toBeVisible();
    await cp.getByTestId("svc-req-photo-input").setInputFiles(await file("plan.jpg"));
    await expect(cp.getByTestId("svc-photos").first()).toBeVisible({ timeout: 60_000 });

    // คนอื่นเห็นใบงานนี้ไม่ได้ (ลูกค้าอีกคน / ผู้ให้บริการที่ยังไม่ถูกจับคู่)
    const op = await persona(browser, other);
    expect((await op.goto(`/my-services/${orderId}`))?.status()).toBe(404);
    expect((await pp.goto(`/provider/${orderId}`))?.status()).toBe(404);

    // ───────── แอดมินจับคู่ ─────────
    log('แอดมินจับคู่');
    await ap.goto(`/admin/services/${orderId}`);
    await ap.getByTestId("svc-match-select").selectOption(providerId);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-status")).toContainText("จับคู่", { timeout: 60_000 });
    await pp.goto(`/provider/${orderId}`);
    await status(pp, "matched");
    // ผู้ให้บริการอาจเป็นแอดมินในใบงานของตัวเองไม่ได้ — ตรวจที่ matchOrderAction (self_review): คนละคนในเทสต์นี้ จึงข้าม

    // ───────── นัดสำรวจ + ข้อความ (ซ่อนช่องทางติดต่อก่อนเซ็นสัญญา) ─────────
    log('นัดสำรวจ + ข้อความ (ซ่อนช่องทางติดต่อก่อนเซ็นสัญญา)');
    const tomorrow = new Date(Date.now() + 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
    await pp.getByTestId("svc-survey-at").fill(`${tomorrow}T10:00`);
    await pp.getByTestId("svc-survey-save").click();
    await status(pp, "survey");
    await cp.reload();
    await status(cp, "survey");
    await cp.getByTestId("svc-comment-body").first().fill("ติดต่อผมได้ที่ 081-234-5678 หรือ ไลน์ไอดี: somchai99 นะครับ");
    await cp.getByTestId("svc-comment-send").first().click();
    await expect(cp.getByTestId("svc-masked-note")).toBeVisible({ timeout: 60_000 });
    await pp.reload();
    const bubble = pp.getByTestId("svc-comment").last();
    await expect(bubble).toContainText("••••");
    await expect(bubble).not.toContainText("081-234-5678");
    await expect(bubble).not.toContainText("somchai99");

    // ───────── ใบเสนอราคา (ต้องมีน้ำหนัก phase รวม 100) ─────────
    log('ใบเสนอราคา (ต้องมีน้ำหนัก phase รวม 100)');
    const quote = async (price1: string) => {
      await pp.goto(`/provider/${orderId}`);
      await pp.getByTestId("svc-q-desc").nth(0).fill("ปูกระเบื้องห้องน้ำ");
      await pp.getByTestId("svc-q-qty").nth(0).fill("10");
      await pp.getByTestId("svc-q-unit").nth(0).fill("ตร.ม.");
      await pp.getByTestId("svc-q-price").nth(0).fill(price1);
      await pp.getByTestId("svc-q-add").click();
      await pp.getByTestId("svc-q-desc").nth(1).fill("ทาสีทั้งห้อง");
      await pp.getByTestId("svc-q-price").nth(1).fill("25000");
      await pp.getByTestId("svc-q-start").fill(bkkToday());
      await expect(pp.getByTestId("svc-q-total")).toContainText("40,000");
      await expect(pp.getByTestId("svc-q-wsum")).toContainText("100%");
      await pp.getByTestId("svc-q-submit").click();
      await status(pp, "quoted");
    };
    await quote("1500");
    await cp.reload();
    await status(cp, "quoted");
    await expect(cp.getByTestId("svc-quote-subtotal")).toContainText("40,000");

    // ลูกค้าขอแก้ → กลับไปขั้นสำรวจ → ผู้ให้บริการเสนอใหม่ (เวอร์ชัน 2)
    await cp.getByTestId("svc-revise-open").click();
    await cp.getByTestId("svc-revise-note").fill("ขอลดราคาปูกระเบื้องหน่อย");
    await cp.getByTestId("svc-revise-send").click();
    await status(cp, "survey");
    await quote("1500");
    await cp.reload();
    await status(cp, "quoted");
    await expect(cp.getByTestId("svc-quote-view")).toContainText("v2");

    // ───────── อนุมัติ + ลงนาม → งวดมัดจำ ─────────
    log('อนุมัติ + ลงนาม → งวดมัดจำ');
    await expect(cp.getByTestId("svc-accept-quote")).toBeDisabled();
    await cp.getByTestId("svc-agree").check();
    await cp.getByTestId("svc-sign-name").fill("สมชาย ทดสอบ");
    await cp.getByTestId("svc-accept-quote").click();
    await cp.waitForURL(/\/pay\/[0-9a-f-]{36}$/, { timeout: 60_000 });
    const dep = await lastPayment(sb, cust.id);
    expect(Number(dep.amount_thb)).toBe(12_000);            // มัดจำ 30% ของ 40,000
    const o1 = (await sb.from("service_orders").select("status, contract_body, contract_sha256, signed_name, total_thb, fee_thb, start_date, end_date").eq("id", orderId).single()).data!;
    expect(o1.status).toBe("awaiting_deposit");
    expect(o1.signed_name).toBe("สมชาย ทดสอบ");
    expect(o1.contract_sha256).toBe(createHash("sha256").update(o1.contract_body as string, "utf8").digest("hex"));
    expect(Number(o1.total_thb)).toBe(40_000);
    expect(Number(o1.fee_thb)).toBe(4_800);                  // ค่าบริการแพลตฟอร์ม 12% (ค่าตั้งต้นของแม่แบบ)
    const tamper = await sb.from("service_orders").update({ contract_body: "แก้สัญญาหลังเซ็น" }).eq("id", orderId).select("id");
    expect(tamper.error?.message ?? "").toContain("locked");  // สัญญาที่เซ็นแล้วแก้ไม่ได้ (trigger)
    const ms = (await sb.from("service_milestones").select("seq, kind, amount_thb, status").eq("order_id", orderId).order("seq")).data!;
    expect(ms.map((m) => [m.kind, Number(m.amount_thb), m.status])).toEqual([["deposit", 12000, "due"], ["progress", 16000, "planned"], ["handover", 8000, "planned"], ["retention", 4000, "planned"]]);
    const skip = await sb.from("service_orders").update({ status: "in_progress" }).eq("id", orderId).select("id");   // ข้ามขั้นไม่ได้ (trigger)
    expect(skip.error).not.toBeNull();

    // ชำระมัดจำ → รอตรวจ → แอดมินอนุมัติ → นัดวันเริ่มงาน
    await paySlip(cp, dep.id);
    await approve(ap, dep.ref_code);
    await cp.goto(`/my-services/${orderId}`);
    await status(cp, "scheduled");
    await expect(cp.getByTestId("svc-stepper")).toHaveAttribute("data-step", "3");

    // ───────── เริ่มงาน + รายงานรายวัน ─────────
    log('เริ่มงาน + รายงานรายวัน');
    await pp.goto(`/provider/${orderId}`);
    await pp.getByTestId("svc-start-work").click();
    await status(pp, "in_progress");
    await expect(pp.getByTestId("svc-log-submit")).toBeDisabled();     // ยังไม่มีสรุป/รูปครบ
    await pp.getByTestId("svc-photo-input").setInputFiles([await file("a.jpg", "#9db8a6"), await file("b.jpg", "#c9b27a"), await file("c.jpg", "#7fa1c4")]);
    await expect(pp.getByTestId("svc-photo-pending").locator("li")).toHaveCount(3, { timeout: 60_000 });
    await cp.reload();                                                   // ลูกค้าไม่เห็นรูปที่ยังไม่ส่งรายงาน
    await expect(cp.getByTestId("svc-log")).toHaveCount(0);
    await expect(cp.getByTestId("svc-no-logs")).toBeVisible();
    await pp.getByTestId("svc-log-newtask").fill("รื้อกระเบื้องเก่า");
    await pp.getByTestId("svc-log-addtask").click();
    await pp.getByTestId("svc-log-summary").fill("รื้อกระเบื้องผนังและพื้นห้องน้ำเสร็จ เตรียมพื้นกันซึม");
    await pp.getByTestId("svc-log-phase-สำรวจและเตรียมพื้นที่").check();
    await pp.getByTestId("svc-log-pct").fill("20");
    await expect(pp.getByTestId("svc-log-submit")).toBeEnabled();
    await pp.getByTestId("svc-log-submit").click();
    await expect(pp.getByTestId("svc-log")).toHaveCount(1, { timeout: 60_000 });
    await cp.reload();
    await expect(cp.getByTestId("svc-log")).toHaveCount(1);
    await expect(cp.getByTestId("svc-log").locator("img")).toHaveCount(3);
    await expect(cp.getByTestId("svc-ring").first()).toContainText("20%");
    await expect(cp.getByTestId("svc-chart")).toBeVisible();
    await expect(cp.getByTestId("svc-chart")).toHaveAttribute("data-actual", "20");
    // ลูกค้าถามบนรายงาน
    await cp.getByTestId("svc-log").locator("summary").click();
    await cp.getByTestId("svc-log").getByTestId("svc-comment-body").fill("สีกระเบื้องใหม่เลือกรุ่นไหนครับ");
    await cp.getByTestId("svc-log").getByTestId("svc-comment-send").click();
    await expect(cp.getByTestId("svc-log").getByTestId("svc-comment")).toHaveCount(1, { timeout: 60_000 });

    // อัปเดตซ้ำวันเดียวกัน → 60% → งวดระหว่างทางถึงกำหนด (ที่ 50%)
    await pp.reload();
    await pp.getByTestId("svc-log-pct").fill("60");
    await pp.getByTestId("svc-log-summary").fill("ปูกระเบื้องผนังห้องน้ำเสร็จ ทำกันซึมเรียบร้อย");
    await pp.getByTestId("svc-log-submit").click();
    await expect.poll(async () => (await sb.from("service_milestones").select("status").eq("order_id", orderId).eq("seq", 2).single()).data?.status, { timeout: 60_000 }).toBe("due");
    await cp.reload();
    await expect(cp.locator('[data-testid="svc-ms-row"][data-kind="progress"]').getByTestId("svc-pay-link")).toBeVisible();

    // ───────── งานเพิ่ม-ลด (ต้องลูกค้าอนุมัติ) ─────────
    log('งานเพิ่ม-ลด (ต้องลูกค้าอนุมัติ)');
    await pp.reload();
    await pp.getByTestId("svc-chg-open").click();
    await pp.getByTestId("svc-chg-title").fill("เพิ่มชั้นวางของในห้องน้ำ");
    await pp.getByTestId("svc-chg-amount").fill("-999999");
    await pp.getByTestId("svc-chg-send").click();                         // ลดมากเกินกว่าจะหักได้ → ปฏิเสธ
    await expect(pp.getByTestId("svc-change-form").getByTestId("svc-err")).toBeVisible();
    await pp.getByTestId("svc-chg-amount").fill("5000");
    await pp.getByTestId("svc-chg-days").fill("1");
    await pp.getByTestId("svc-chg-send").click();
    await expect(pp.locator('[data-testid="svc-change"][data-status="proposed"]')).toHaveCount(1, { timeout: 60_000 });
    await cp.reload();
    await cp.getByTestId("svc-change-approve").click();
    await expect(cp.locator('[data-testid="svc-change"][data-status="approved"]')).toHaveCount(1, { timeout: 60_000 });
    await expect(cp.getByTestId("svc-total")).toContainText("45,000");
    await expect(cp.locator('[data-testid="svc-ms-row"][data-kind="extra"]')).toHaveCount(1);
    const o2 = (await sb.from("service_orders").select("end_date, total_thb").eq("id", orderId).single()).data!;
    expect(Number(o2.total_thb)).toBe(45_000);
    expect(o2.end_date).toBe(new Date(new Date(o1.end_date as string + "T00:00:00Z").getTime() + 86_400_000).toISOString().slice(0, 10));

    // ───────── ครบ 100% → ส่งตรวจรับ ─────────
    log('ครบ 100% → ส่งตรวจรับ');
    await pp.reload();
    await expect(pp.getByTestId("svc-ready")).toBeDisabled();             // ยังไม่ครบ 100%/ทุกขั้น
    for (const cb of await pp.locator('[data-testid^="svc-log-phase-"]:not([disabled])').all()) await cb.check();
    await pp.getByTestId("svc-log-pct").fill("100");
    await pp.getByTestId("svc-log-summary").fill("งานเสร็จครบทุกขั้น ทำความสะอาดแล้ว");
    await pp.getByTestId("svc-log-submit").click();
    await expect.poll(async () => (await sb.from("service_orders").select("progress").eq("id", orderId).single()).data?.progress, { timeout: 60_000 }).toBe(100);
    await pp.reload();
    await expect(pp.getByTestId("svc-ready")).toBeEnabled();
    await pp.getByTestId("svc-ready").click();
    await status(pp, "ready_for_inspection");
    expect((await sb.from("service_milestones").select("status").eq("order_id", orderId).eq("seq", 3).single()).data?.status).toBe("due");

    // ───────── ตรวจรับรอบ 1: ผ่าน 8 · ไม่ผ่าน 2 ─────────
    log('ตรวจรับรอบ 1: ผ่าน 8 · ไม่ผ่าน 2');
    await cp.reload();
    await status(cp, "ready_for_inspection");
    const items = cp.getByTestId("svc-insp-item");
    await expect(items).toHaveCount(10);
    await expect(cp.getByTestId("svc-submit-inspection")).toBeDisabled();  // ยังตรวจไม่ครบ
    for (let i = 0; i < 8; i++) { await items.nth(i).getByTestId("svc-item-pass").click(); await expect(items.nth(i)).toHaveAttribute("data-status", "pass"); }
    await items.nth(8).getByTestId("svc-item-fail").click();
    await expect(items.nth(8)).toHaveAttribute("data-status", "fail");
    await items.nth(8).getByTestId("svc-item-note").fill("น้ำซึมที่มุมผนัง");
    await items.nth(8).getByTestId("svc-item-note").blur();
    await items.nth(8).getByTestId("svc-insp-photo-input").setInputFiles(await file("leak.jpg", "#b4412f"));
    await items.nth(9).getByTestId("svc-item-fail").click();
    await expect(items.nth(9)).toHaveAttribute("data-status", "fail");
    await items.nth(9).getByTestId("svc-item-note").fill("ซิลิโคนไม่เรียบ");
    await items.nth(9).getByTestId("svc-item-note").blur();
    await expect(cp.getByTestId("svc-insp-summary")).toContainText("ผ่าน 8");
    await cp.getByTestId("svc-submit-inspection").click();
    await status(cp, "rework");
    await expect(cp.getByTestId("svc-defect")).toHaveCount(2);

    // ───────── แก้งาน → ตรวจซ้ำเฉพาะข้อที่แก้ ─────────
    log('แก้งาน → ตรวจซ้ำเฉพาะข้อที่แก้');
    await pp.reload();
    await status(pp, "rework");
    const defects = pp.getByTestId("svc-defect");
    await expect(defects).toHaveCount(2);
    await expect(pp.getByTestId("svc-resubmit")).toBeDisabled();
    await defects.nth(0).getByTestId("svc-fix-note").fill("ทากันซึมซ้ำและทดสอบขังน้ำใหม่");
    await defects.nth(0).getByTestId("svc-fix-photo-input").setInputFiles(await file("fixed.jpg", "#2e7d4f"));
    await defects.nth(0).getByTestId("svc-fix-send").click();
    await expect(pp.locator('[data-testid="svc-defect"][data-status="fixed"]')).toHaveCount(1, { timeout: 60_000 });
    await pp.getByTestId("svc-defect").and(pp.locator('[data-status="open"]')).getByTestId("svc-fix-note").fill("เก็บซิลิโคนใหม่");
    await pp.getByTestId("svc-defect").and(pp.locator('[data-status="open"]')).getByTestId("svc-fix-send").click();
    await expect(pp.getByTestId("svc-resubmit")).toBeEnabled({ timeout: 60_000 });
    await pp.getByTestId("svc-resubmit").click();
    await status(pp, "ready_for_inspection");

    await cp.reload();
    await status(cp, "ready_for_inspection");
    await expect(cp.getByTestId("svc-inspection")).toHaveAttribute("data-round", "2");
    const items2 = cp.getByTestId("svc-insp-item");
    await expect(items2).toHaveCount(2);
    await items2.nth(0).getByTestId("svc-item-pass").click();
    await expect(items2.nth(0)).toHaveAttribute("data-status", "pass");
    await items2.nth(1).getByTestId("svc-item-fail").click();
    await items2.nth(1).getByTestId("svc-item-note").fill("ยังไม่เนียนนัก แต่ยอมรับได้");
    await expect(items2.nth(1).getByTestId("svc-item-waive")).toBeEnabled();
    await items2.nth(1).getByTestId("svc-item-waive").click();
    await expect(items2.nth(1)).toHaveAttribute("data-status", "waived");
    await cp.getByTestId("svc-submit-inspection").click();
    await expect(cp.getByTestId("svc-signoff")).toBeVisible({ timeout: 60_000 });

    // ───────── ลงนามรับมอบ → งวดเงินประกันผลงาน (ที่เก็บไว้) ─────────
    log('ลงนามรับมอบ → งวดเงินประกันผลงาน (ที่เก็บไว้)');
    await expect(cp.getByTestId("svc-accept-work")).toBeDisabled();
    await cp.getByTestId("svc-accept-name").fill("สมชาย ทดสอบ");
    await cp.getByTestId("svc-accept-remarks").fill("ซิลิโคนบางจุดยอมรับตามที่ระบุ");
    await cp.getByTestId("svc-accept-work").click();
    await cp.waitForURL(/\/pay\/[0-9a-f-]{36}$/, { timeout: 60_000 });
    const ret = await lastPayment(sb, cust.id);
    expect(Number(ret.amount_thb)).toBe(4_000);
    expect((await sb.from("service_orders").select("status, accepted_name").eq("id", orderId).single()).data).toMatchObject({ status: "awaiting_retention", accepted_name: "สมชาย ทดสอบ" });
    await paySlip(cp, ret.id);
    await approve(ap, ret.ref_code);
    await cp.goto(`/my-services/${orderId}`);
    await status(cp, "warranty");
    const o3 = (await sb.from("service_orders").select("warranty_until").eq("id", orderId).single()).data!;
    const days = Math.round((new Date(o3.warranty_until as string).getTime() - new Date(bkkToday()).getTime()) / 86_400_000);
    expect(days).toBeGreaterThanOrEqual(364); expect(days).toBeLessThanOrEqual(366);   // รีโนเวต 1 ปี

    // ───────── ประกัน → แจ้งปัญหา → ผู้ให้บริการแก้ ─────────
    log('ประกัน → แจ้งปัญหา → ผู้ให้บริการแก้');
    await cp.getByTestId("svc-claim-title").fill("กระเบื้องหลุดที่มุมประตู");
    await cp.getByTestId("svc-claim-send").click();
    await expect(cp.getByTestId("svc-claim")).toHaveCount(1, { timeout: 60_000 });
    await pp.goto(`/provider/${orderId}`);
    await pp.getByTestId("svc-claim-res").fill("ซ่อมเรียบร้อยเมื่อวันที่ติดต่อ");
    await pp.getByTestId("svc-claim-resolve").click();
    await expect(pp.locator('[data-testid="svc-claim"][data-status="resolved"]')).toHaveCount(1, { timeout: 60_000 });

    // ───────── รีวิว ─────────
    log('รีวิว');
    await cp.reload();
    await cp.getByTestId("svc-rate-quality-4").click();
    await cp.getByTestId("svc-review-comment").fill("ทำงานเรียบร้อย ส่งรูปทุกวัน");
    await cp.getByTestId("svc-review-send").click();
    await expect(cp.getByTestId("svc-review-done")).toBeVisible({ timeout: 60_000 });
    const pr = (await sb.from("service_providers").select("rating_count, rating_avg").eq("id", providerId).single()).data!;
    expect(pr.rating_count).toBe(1);
    expect(Number(pr.rating_avg)).toBeGreaterThan(4);

    // ───────── หลักฐานในฐานข้อมูล ─────────
    log('หลักฐานในฐานข้อมูล');
    const acts = (await sb.from("audit_log").select("action").or(`entity_id.eq.${orderId}`)).data!.map((r) => r.action as string);
    for (const a of ["service.contract_sign", "service.accept"]) expect(acts, a).toContain(a);
    expect((await sb.from("notifications").select("kind").eq("user_id", cust.id).in("kind", ["svc_payment_due", "svc_log_posted", "svc_ready"])).data!.length).toBeGreaterThanOrEqual(3);
    expect((await sb.from("service_media").select("id", { count: "exact", head: true }).eq("order_id", orderId)).count).toBe(6);   // รูปแนบคำขอ 1 + รูปรายงาน 3 + หลักฐานตรวจรับ 1 + รูปหลังแก้ 1
    expect((await sb.from("service_defects").select("status").eq("order_id", orderId)).data!.every((d) => d.status === "verified")).toBe(true);
    await op.context().close(); await cp.context().close(); await pp.context().close(); await ap.context().close();
  } catch (e) {
    for (const [i, p] of shots.entries()) await p.screenshot({ path: `test-results/p12-fail-${i}.png`, fullPage: true }).catch(() => {});
    throw e;
  } finally {
    for (const u of [cust, provUser, other, admin]) await u.cleanup();
  }
});
