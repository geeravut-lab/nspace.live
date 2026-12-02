import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { adminClient, createTempUser, signIn, userClient } from "./helpers";

// รอบสลับระหว่าง server action บนเครือข่ายทดสอบใช้ ~5 วินาทีต่อครั้ง (ผ่านพร็อกซี) → เพิ่มเวลารอ ไม่ใช่ลดการตรวจ
const expect = baseExpect.configure({ timeout: 60_000 });
test.use({ actionTimeout: 45_000 });
test.setTimeout(1_500_000);
const t0 = Date.now();
const log = (m: string) => console.log(`[+${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const photo = (c: string) => sharp({ create: { width: 640, height: 420, channels: 3, background: c } }).jpeg().toBuffer();
const file = async (name: string, c = "#9db8a6") => ({ name, mimeType: "image/jpeg", buffer: await photo(c) });
type SB = ReturnType<typeof adminClient>;

async function persona(browser: Browser, u: { email: string; password: string }) {
  const ctx = await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page, u.email, u.password);
  return page;
}
const status = (p: Page, s: string) => expect(p.getByTestId("svc-order")).toHaveAttribute("data-status", s);
const lastPayment = async (sb: SB, userId: string) => (await sb.from("payments").select("id, status, amount_thb, ref_code, kind, ref_id").eq("user_id", userId).eq("kind", "service").order("created_at", { ascending: false }).limit(1).single()).data!;
async function paySlip(page: Page, paymentId: string) {
  await page.goto(`/pay/${paymentId}`);
  await page.getByTestId("slip-file").setInputFiles({ name: "slip.jpg", mimeType: "image/jpeg", buffer: await photo("#e8f0ff") });
  const resp = page.waitForResponse((r) => r.url().includes("/slip") && r.request().method() === "POST");
  await page.getByTestId("slip-submit").click();
  const r = await resp;
  if (!r.ok()) console.log("slip upload failed", r.status(), await r.text());
  await expect(page.getByTestId("pay-wait")).toBeVisible();
}
async function approve(adminPage: Page, ref: string) {
  await adminPage.goto("/admin/payments");
  const item = adminPage.locator(`[data-testid="pay-item"][data-ref="${ref}"]`);
  await item.getByTestId("pay-approve").click();
  await expect(item).toHaveCount(0, { timeout: 60_000 });
}

const CODE = "inspect_handover";   // โฟลว์ report · 8 หัวข้อตรวจ · ต้องใช้ใบอนุญาต — ไม่มีเทสต์อื่นอ้างถึง
const PRICE = 3500;

test("visit flow (inspection report): fixed price → accept → sign → pay → findings → report dashboard → receive → payout → business report", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const provUser = await createTempUser({ admin: false, roles: ["customer", "provider"] });
  const payer = await createTempUser({ admin: true, roles: ["customer"] });          // เจ้าหน้าที่คนละคนกับเจ้าของผู้ให้บริการ
  const orig = (await sb.from("service_types").select("active, price_mode, base_price, warranty_days, fee_pct").eq("code", CODE).single()).data!;
  let orderId = "";
  try {
    // แคตตาล็อกยังไม่มีราคา → ยังขอไม่ได้ (เปิดใช้งานแต่ไม่ตั้งราคา = "เร็วๆ นี้")
    await sb.from("service_types").update({ active: true, price_mode: "quote", base_price: null }).eq("code", CODE).select("code");
    const cp = await persona(browser, cust);
    await cp.goto(`/services/${CODE}`);
    await expect(cp.getByTestId("svc-soon")).toBeVisible();
    await cp.goto("/services");
    await expect(cp.locator(`[data-testid="svc-card-soon"][data-code="${CODE}"]`)).toBeVisible();

    // แอดมินตั้งราคา + ไม่มีประกัน → เปิดจริง
    await sb.from("service_types").update({ active: true, price_mode: "fixed", base_price: PRICE, warranty_days: 0, fee_pct: 20 }).eq("code", CODE).select("code");
    const provRow = await sb.from("service_providers").insert({ owner_user: provUser.id, name: "QA ผู้ตรวจบ้านทดสอบ", kind: "company", status: "approved", provinces: ["nonthaburi"], service_codes: [CODE], reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");
    expect(provRow.error).toBeNull();
    const providerId = provRow.data![0].id as string;
    await sb.from("provider_credentials").insert({ provider_id: providerId, kind: "license", storage_path: `${providerId}/lic.jpg`, status: "verified", reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");

    log("แคตตาล็อกแสดงราคา + ฟอร์มขอ");
    await cp.goto("/services");
    await expect(cp.locator(`[data-testid="svc-card"][data-code="${CODE}"]`).getByTestId("svc-card-price")).toContainText("3,500");
    await cp.goto(`/services/${CODE}`);
    await expect(cp.getByTestId("svc-req-total")).toContainText("3,500");
    await cp.getByTestId("svc-req-title").fill("QA ตรวจรับบ้านใหม่ หลังที่ 7");
    await cp.getByTestId("svc-req-address").fill("หมู่บ้านทดสอบ");
    await cp.getByTestId("svc-req-province").selectOption("nonthaburi");
    await cp.getByTestId("svc-req-submit").click();
    await cp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/);
    orderId = cp.url().split("/").pop()!;
    await status(cp, "requested");
    await expect(cp.getByTestId("svc-total")).toContainText("3,500");
    expect(Number((await sb.from("service_orders").select("total_thb").eq("id", orderId).single()).data!.total_thb)).toBe(PRICE);

    log("แอดมินจับคู่ → ผู้ให้บริการรับนัด");
    const ap = await persona(browser, admin);
    await ap.goto(`/admin/services/${orderId}`);
    await ap.getByTestId("svc-match-select").selectOption(providerId);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-status")).toContainText("จับคู่", { timeout: 60_000 });
    const pp = await persona(browser, provUser);
    await pp.goto(`/provider/${orderId}`);
    await status(pp, "matched");
    await expect(pp.getByTestId("svc-visit-accept-section")).toBeVisible();
    await expect(pp.getByTestId("svc-survey-section")).toHaveCount(0);          // ไม่มีขั้นสำรวจ/ใบเสนอราคาในโฟลว์นี้
    await pp.getByTestId("svc-visit-accept-btn").click();
    await status(pp, "awaiting_deposit");
    const { data: ms } = await sb.from("service_milestones").select("kind, amount_thb, pct, status").eq("order_id", orderId);
    expect(ms).toHaveLength(1);
    expect(ms![0]).toMatchObject({ kind: "deposit", pct: 100, status: "planned" });
    expect(Number(ms![0].amount_thb)).toBe(PRICE);
    expect((await sb.from("service_phases").select("id").eq("order_id", orderId)).data).toHaveLength(2);   // ตรวจหน้างาน + จัดทำรายงาน

    log("ลูกค้ายืนยันการจอง (เซ็นสัญญา) → ชำระเต็มจำนวน");
    await cp.goto(`/my-services/${orderId}`);
    await status(cp, "awaiting_deposit");
    await expect(cp.getByTestId("svc-visit-book-section")).toBeVisible();
    await expect(cp.getByTestId("svc-visit-confirm")).toBeDisabled();
    await cp.getByTestId("svc-agree").check();
    await cp.getByTestId("svc-sign-name").fill("QA ลูกค้า ทดสอบ");
    await cp.getByTestId("svc-visit-confirm").click();
    await cp.waitForURL(/\/pay\//, { timeout: 60_000 });
    const pay = await lastPayment(sb, cust.id);
    expect(Number(pay.amount_thb)).toBe(PRICE);
    const signed = (await sb.from("service_orders").select("signed_at, signed_name, contract_sha256, contract_body").eq("id", orderId).single()).data!;
    expect(signed.signed_at).not.toBeNull();
    expect(signed.contract_sha256).toMatch(/^[0-9a-f]{64}$/);
    // สัญญาที่เซ็นแล้วล็อก (ฐานข้อมูลปฏิเสธการแก้)
    const tamper = await sb.from("service_orders").update({ contract_body: "tampered" }).eq("id", orderId).select("id");
    expect(tamper.error).not.toBeNull();
    // เซ็นแล้วยกเลิกเองไม่ได้ (ต้องผ่านเจ้าหน้าที่)
    await cp.goto(`/my-services/${orderId}`);
    await expect(cp.getByTestId("svc-cancel-open")).toHaveCount(0);
    await paySlip(cp, pay.id);
    const pp2 = await persona(browser, payer);
    await approve(pp2, pay.ref_code);
    await pp.goto(`/provider/${orderId}`);
    await status(pp, "scheduled");

    log("เริ่มงาน → ลงข้อพบทุกหัวข้อ");
    await pp.getByTestId("svc-start-work").click();
    await status(pp, "in_progress");
    await cp.goto(`/my-services/${orderId}`);
    await expect(cp.getByTestId("svc-report-section")).toHaveCount(0);           // ลูกค้ายังไม่เห็นรายงานฉบับร่าง
    await expect(pp.getByTestId("svc-findings-section")).toBeVisible();
    const sections = (await sb.from("service_types").select("checklist").eq("code", CODE).single()).data!.checklist as { th: string; en: string }[];
    expect(sections.length).toBe(8);
    const add = async (idx: number, sev: string, title: string, extra: { cmin?: string; cmax?: string } = {}) => {
      await pp.getByTestId("svc-fnd-section").selectOption(sections[idx].th);
      await pp.getByTestId(`svc-fnd-sev-${sev}`).check();
      await pp.getByTestId("svc-fnd-title").fill(title);
      if (extra.cmin) await pp.getByTestId("svc-fnd-cmin").fill(extra.cmin);
      if (extra.cmax) await pp.getByTestId("svc-fnd-cmax").fill(extra.cmax);
      const n = await pp.getByTestId("svc-finding").count();
      await pp.getByTestId("svc-fnd-add").click();
      await expect(pp.getByTestId("svc-finding")).toHaveCount(n + 1);
    };
    await add(0, "ok", "สีผนังเรียบร้อยดี");
    await add(1, "minor", "กระเบื้องห้องนอนมีรอยบิ่นเล็กน้อย", { cmin: "500", cmax: "800" });
    await add(2, "ok", "ประตู-หน้าต่างปิดสนิท");
    await add(3, "major", "ก๊อกน้ำห้องน้ำชั้นล่างรั่วซึม", { cmin: "4000", cmax: "9000" });
    await add(4, "ok", "สวิตช์และปลั๊กใช้งานได้ครบ");
    await add(5, "ok", "แรงดันน้ำปกติ");
    await add(6, "critical", "พบรอยร้าวโครงสร้างที่ผนังครัว", { cmin: "12000", cmax: "20000" });
    // ครบ 7 จาก 8 หัวข้อ → ส่งมอบไม่ได้ (บอกว่าขาดหัวข้อไหน)
    await expect(pp.getByTestId("svc-rep-missing")).toContainText(sections[7].th);
    await expect(pp.getByTestId("svc-deliver-btn")).toBeDisabled();
    // รูปหลักฐานของข้อพบเร่งด่วน
    const crit = pp.locator('[data-testid="svc-finding"][data-severity="critical"]');
    await crit.getByTestId("svc-fnd-photo-input").setInputFiles(await file("crack.jpg", "#a65b4a"));
    await expect(crit.getByTestId("svc-fnd-photo-pending").locator("li")).toHaveCount(1, { timeout: 60_000 });
    await add(7, "ok", "ระบบทางเข้าและส่วนกลางเรียบร้อย");
    await expect(pp.getByTestId("svc-rep-missing")).toHaveCount(0);

    log("รายงานตรวจ/ส่งมอบ");
    // ส่งมอบก่อนทำรายงานหน้างานครบ 100% ไม่ได้
    await expect(pp.getByTestId("svc-deliver-btn")).toBeDisabled();
    await pp.getByTestId("svc-photo-input").setInputFiles([await file("a.jpg"), await file("b.jpg", "#c9b27a"), await file("c.jpg", "#7fa1c4")]);
    await expect(pp.getByTestId("svc-photo-pending").locator("li")).toHaveCount(3, { timeout: 60_000 });
    for (const cb of await pp.locator('[data-testid^="svc-log-phase-"]:not([disabled])').all()) await cb.check();
    await pp.getByTestId("svc-log-pct").fill("100");
    await pp.getByTestId("svc-log-summary").fill("ตรวจครบทุกหัวข้อ ถ่ายรูปหลักฐานแล้ว");
    await pp.getByTestId("svc-log-submit").click();
    await expect(pp.getByTestId("svc-log")).toHaveCount(1, { timeout: 60_000 });
    await pp.reload();
    await expect(pp.getByTestId("svc-deliver-btn")).toBeDisabled();            // ยังไม่มีสรุปรายงาน
    await pp.getByTestId("svc-rep-summary").fill("โดยรวมสภาพดี แต่มีรอยร้าวที่ผนังครัวและก๊อกรั่ว แนะนำให้แก้ก่อนโอน");
    await expect(pp.getByTestId("svc-deliver-btn")).toBeEnabled();
    await pp.getByTestId("svc-deliver-btn").click();
    await status(pp, "ready_for_inspection");

    log("แดชบอร์ดรายงานของลูกค้า");
    await cp.goto(`/my-services/${orderId}`);
    await status(cp, "ready_for_inspection");
    await expect(cp.getByTestId("rep-dashboard")).toBeVisible();
    await expect(cp.getByTestId("rep-score")).toHaveAttribute("data-score", String(100 - 2 - 7 - 15));
    for (const [sev, n] of [["ok", 5], ["minor", 1], ["major", 1], ["critical", 1]] as const) await expect(cp.getByTestId(`rep-count-${sev}`)).toHaveAttribute("data-n", String(n));
    await expect(cp.getByTestId("rep-cost")).toContainText("16,500");           // 500+4000+12000
    await expect(cp.getByTestId("rep-cost")).toContainText("29,800");           // 800+9000+20000
    await expect(cp.getByTestId("rep-sections").getByTestId("rep-section-row")).toHaveCount(8);
    await expect(cp.getByTestId("rep-important").getByTestId("rep-finding")).toHaveCount(2);
    await expect(cp.getByTestId("rep-important").locator("img")).toHaveCount(1);   // รูปหลักฐานข้อเร่งด่วน
    // กฎความเป็นส่วนตัว: ลูกค้าอ่านรายงานผ่าน RLS ได้หลังส่งมอบเท่านั้น; คนนอกอ่านไม่ได้
    const cc = await userClient(cust.email, cust.password);
    expect((await cc.from("service_findings").select("id").eq("order_id", orderId)).data).toHaveLength(8);
    const oc = await userClient(payer.email, payer.password);                   // แอดมิน(เจ้าหน้าที่) อ่านได้
    expect((await oc.from("service_findings").select("id").eq("order_id", orderId)).data).toHaveLength(8);
    const stranger = await createTempUser({ admin: false, roles: ["customer"] });
    try {
      const sc = await userClient(stranger.email, stranger.password);
      expect((await sc.from("service_findings").select("id").eq("order_id", orderId)).data ?? []).toHaveLength(0);
      expect((await sc.from("service_payouts").select("id")).data ?? []).toHaveLength(0);
    } finally { await stranger.cleanup(); }
    expect((await cc.from("service_payouts").select("id").limit(5)).data ?? []).toHaveLength(0);    // ลูกค้าไม่เห็นค่าธรรมเนียม/ยอดจ่าย

    // ขอใบเสนอราคาซ่อมจากรายงาน → ฟอร์มซ่อมเติมข้อพบสำคัญให้
    const cta = cp.getByTestId("rep-cta-link");
    await expect(cta).toHaveAttribute("href", `/services/renovation?from=${orderId}`);
    await cta.click();
    await expect(cp.getByTestId("svc-req-from-report")).toBeVisible();
    await expect(cp.getByTestId("svc-req-desc")).toHaveValue(/รอยร้าวโครงสร้าง/);
    await expect(cp.getByTestId("svc-req-desc")).not.toHaveValue(/สีผนังเรียบร้อย/);
    // รายงานของคนอื่นเติมให้ไม่ได้
    const op = await persona(browser, provUser);
    await op.goto(`/services/renovation?from=${orderId}`);
    await expect(op.getByTestId("svc-req-from-report")).toHaveCount(0);

    log("ยืนยันรับมอบ → ปิดงาน (ไม่มีประกัน) + สร้างรายการจ่าย");
    await cp.goto(`/my-services/${orderId}`);
    await cp.getByTestId("svc-sign-name").fill("QA ลูกค้า ทดสอบ");
    await cp.getByTestId("svc-confirm-delivery-btn").click();
    await status(cp, "closed");
    const po = (await sb.from("service_payouts").select("gross_thb, fee_thb, net_thb, status").eq("order_id", orderId).single()).data!;
    expect([Number(po.gross_thb), Number(po.fee_thb), Number(po.net_thb), po.status]).toEqual([PRICE, 700, 2800, "pending"]);

    log("แอดมินโอนให้ผู้ให้บริการ");
    await pp2.goto("/admin/services/payouts");
    const row = pp2.locator(`[data-testid="po-row"][data-order="${orderId}"]`);
    await expect(row.getByTestId("po-net")).toContainText("2,800");
    await expect(row.getByTestId("payout-pay")).toBeDisabled();                   // ยังไม่ใส่เลขอ้างอิง
    await row.getByTestId("payout-ref").fill("TRF-QA-0001");
    await row.getByTestId("payout-pay").click();
    await expect(row).toHaveCount(0, { timeout: 60_000 });
    const paid = (await sb.from("service_payouts").select("status, reference, paid_by").eq("order_id", orderId).single()).data!;
    expect(paid).toMatchObject({ status: "paid", reference: "TRF-QA-0001", paid_by: payer.id });
    // จ่ายแล้วแก้ไม่ได้
    expect((await sb.from("service_payouts").update({ net_thb: 1, gross_thb: 1, fee_thb: 0 }).eq("order_id", orderId).select("id")).error).not.toBeNull();
    await pp.goto("/provider");
    await expect(pp.locator('[data-testid="provider-payout"][data-status="paid"]')).toHaveCount(1);
    await expect(pp.getByTestId("provider-payouts")).toContainText("2,800");

    log("รายงานธุรกิจ");
    await pp2.goto("/admin/services/reports?days=30");
    await expect(pp2.getByTestId("rp-kpis")).toBeVisible();
    await expect(pp2.getByTestId("rp-funnel").locator('[data-step="accepted"]')).not.toHaveAttribute("data-n", "0");
    await expect(pp2.getByTestId("rp-by-type")).toContainText("3,500");
  } finally {
    await sb.from("service_types").update({ active: orig.active, price_mode: orig.price_mode, base_price: orig.base_price, warranty_days: orig.warranty_days, fee_pct: orig.fee_pct }).eq("code", CODE).select("code");
    if (orderId) await sb.from("service_payouts").delete().eq("order_id", orderId);
    for (const u of [cust, provUser, admin, payer]) { const { purgeServices } = await import("./helpers"); await purgeServices(u.id); }
    for (const u of [cust, provUser, admin, payer]) await u.cleanup();
  }
});

test("visit flow (recurring package): plan has one phase per visit, price per sqm needs an area", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const provUser = await createTempUser({ admin: false, roles: ["customer", "provider"] });
  const orig = (await sb.from("service_types").select("active, price_mode, base_price, visits, visit_every_days").eq("code", "pool_care").single()).data!;
  try {
    await sb.from("service_types").update({ active: true, price_mode: "per_sqm", base_price: 50, visits: 4, visit_every_days: 7 }).eq("code", "pool_care").select("code");
    const prov = await sb.from("service_providers").insert({ owner_user: provUser.id, name: "QA ทีมดูแลสระ", kind: "team", status: "approved", provinces: ["nonthaburi"], service_codes: ["pool_care"], reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");
    const providerId = prov.data![0].id as string;
    const cp = await persona(browser, cust);
    await cp.goto("/services/pool_care");
    await expect(cp.getByTestId("svc-req-total")).toBeVisible();                 // ยังไม่กรอกพื้นที่ → บอกให้กรอก
    await cp.getByTestId("svc-req-title").fill("QA ดูแลสระรายเดือน");
    await cp.getByTestId("svc-req-submit").click();                              // ไม่มีพื้นที่ → ปฏิเสธ
    await expect(cp.getByTestId("svc-err")).toBeVisible();
    await cp.getByTestId("svc-req-area").fill("24");
    await expect(cp.getByTestId("svc-req-total")).toContainText("1,200");        // 50 × 24
    await cp.getByTestId("svc-req-submit").click();
    await cp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/);
    const orderId = cp.url().split("/").pop()!;
    await status(cp, "requested");
    const ap = await persona(browser, admin);
    await ap.goto(`/admin/services/${orderId}`);
    await ap.getByTestId("svc-match-select").selectOption(providerId);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-status")).toContainText("จับคู่", { timeout: 60_000 });
    const pp = await persona(browser, provUser);
    await pp.goto(`/provider/${orderId}`);
    await pp.getByTestId("svc-visit-accept-btn").click();
    await status(pp, "awaiting_deposit");
    const phases = (await sb.from("service_phases").select("seq, weight, planned_start, planned_end").eq("order_id", orderId).order("seq")).data!;
    expect(phases).toHaveLength(4);
    expect(phases.reduce((s, p) => s + p.weight, 0)).toBe(100);
    const o = (await sb.from("service_orders").select("start_date, end_date, total_thb").eq("id", orderId).single()).data!;
    expect(Number(o.total_thb)).toBe(1200);
    expect((new Date(o.end_date as string).getTime() - new Date(o.start_date as string).getTime()) / 86_400_000).toBe(27);   // 4 รอบ × 7 วัน − 1
    // ลูกค้ายังไม่เซ็น → ยกเลิกเองได้ (งวดที่วางแผนไว้ถูกยกเลิกตาม)
    await cp.goto(`/my-services/${orderId}`);
    await cp.getByTestId("svc-cancel-open").click();
    await cp.getByTestId("svc-cancel-confirm").click();
    await status(cp, "cancelled");
    expect((await sb.from("service_milestones").select("status").eq("order_id", orderId)).data!.every((m) => m.status === "cancelled")).toBe(true);
  } finally {
    await sb.from("service_types").update({ active: orig.active, price_mode: orig.price_mode, base_price: orig.base_price, visits: orig.visits, visit_every_days: orig.visit_every_days }).eq("code", "pool_care").select("code");
    const { purgeServices } = await import("./helpers");
    for (const u of [cust, provUser, admin]) await purgeServices(u.id);
    for (const u of [cust, provUser, admin]) await u.cleanup();
  }
});
