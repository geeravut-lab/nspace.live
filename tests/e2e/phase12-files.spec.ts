import { test } from "@playwright/test";
import { adminClient, createTempUser, purgeServices, userClient } from "./helpers";
import { approve, desktopOnly, expect, file, lastPayment, log, paySlip, persona, status } from "./svc-helpers";

test.use({ actionTimeout: 45_000 });
test.setTimeout(1_500_000);
const CODE = "tax_advice";   // report + ส่งมอบเป็นไฟล์ + ต้องใช้ใบอนุญาต
const PRICE = 2000;
const pdf = (n = 3000) => Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(n, 0x20), Buffer.from("\n%%EOF")]);

test("files delivery: summary + at least one file/link, allowed hosts only, real file types, customer sees them only after delivery", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const provUser = await createTempUser({ admin: false, roles: ["customer", "provider"] });
  const payer = await createTempUser({ admin: true, roles: ["customer"] });
  const orig = (await sb.from("service_types").select("active, audience, price_mode, base_price, warranty_days, fee_pct").eq("code", CODE).single()).data!;
  let orderId = "";
  try {
    await sb.from("service_types").update({ active: true, audience: "public", price_mode: "fixed", base_price: PRICE, warranty_days: 0, fee_pct: 20 }).eq("code", CODE).select("code");
    const prov = await sb.from("service_providers").insert({ owner_user: provUser.id, name: "QA ที่ปรึกษาภาษีทดสอบ", kind: "company", status: "approved", provinces: ["bangkok"], service_codes: [CODE], reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");
    const providerId = prov.data![0].id as string;
    await sb.from("provider_credentials").insert({ provider_id: providerId, kind: "license", storage_path: `${providerId}/lic.jpg`, status: "verified", reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("id");

    const cp = await persona(browser, cust), ap = await persona(browser, admin), pp = await persona(browser, provUser);
    await cp.goto(`/services/${CODE}`);
    await cp.getByTestId("svc-req-title").fill("QA ขอคำแนะนำภาษีโอน");
    await cp.getByTestId("svc-req-submit").click();
    await cp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/);
    orderId = cp.url().split("/").pop()!;
    await ap.goto(`/admin/services/${orderId}`);
    await ap.getByTestId("svc-match-select").selectOption(providerId);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-status")).toContainText("จับคู่", { timeout: 60_000 });
    await pp.goto(`/provider/${orderId}`);
    await pp.getByTestId("svc-visit-accept-btn").click();
    await status(pp, "awaiting_deposit");
    await cp.goto(`/my-services/${orderId}`);
    await cp.getByTestId("svc-agree").check();
    await cp.getByTestId("svc-sign-name").fill("QA ลูกค้า");
    await cp.getByTestId("svc-visit-confirm").click();
    await cp.waitForURL(/\/pay\//, { timeout: 60_000 });
    const pay = await lastPayment(sb, cust.id);
    await paySlip(cp, pay.id);
    await approve(await persona(browser, payer), pay.ref_code);
    await pp.goto(`/provider/${orderId}`);
    await status(pp, "scheduled");
    await pp.getByTestId("svc-start-work").click();
    await status(pp, "in_progress");

    log("ไม่มีไฟล์ → ส่งมอบไม่ได้");
    await expect(pp.getByTestId("svc-deliverables-section")).toBeVisible();
    await expect(pp.getByTestId("svc-findings-section")).toHaveCount(0);        // โหมดไฟล์: ไม่มีข้อพบ/คะแนน
    await pp.getByTestId("svc-photo-input").setInputFiles([await file("a.jpg"), await file("b.jpg", "#c9b27a"), await file("c.jpg", "#7fa1c4")]);
    await expect(pp.getByTestId("svc-photo-pending").locator("li")).toHaveCount(3, { timeout: 60_000 });
    for (const cb of await pp.locator('[data-testid^="svc-log-phase-"]:not([disabled])').all()) await cb.check();
    await pp.getByTestId("svc-log-pct").fill("100");
    await pp.getByTestId("svc-log-summary").fill("ประชุมและคำนวณภาษีเสร็จแล้ว");
    await pp.getByTestId("svc-log-submit").click();
    await expect(pp.getByTestId("svc-log")).toHaveCount(1, { timeout: 60_000 });
    await pp.reload();
    await pp.getByTestId("svc-rep-summary").fill("สรุปภาษีโอนและแนวทางลดหย่อนตามไฟล์แนบ");
    await expect(pp.getByTestId("svc-deliver-btn")).toBeDisabled();
    await expect(pp.getByTestId("svc-dlv-missing")).toBeVisible();

    log("ไฟล์ปลอม/ชนิดไม่รองรับ/ลิงก์นอกรายการถูกปฏิเสธ");
    await pp.getByTestId("svc-dlv-input").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello world, not allowed") });
    await expect(pp.getByTestId("svc-dlv-err")).toBeVisible();
    await pp.getByTestId("svc-dlv-input").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not really a pdf file at all") });
    await expect(pp.getByTestId("svc-dlv-err")).toBeVisible();
    expect((await sb.from("service_deliverables").select("id").eq("order_id", orderId)).data).toHaveLength(0);
    expect((await sb.storage.from("service-deliverables").list(orderId)).data ?? []).toHaveLength(0);   // ไฟล์ปลอมถูกลบจากที่เก็บ
    await pp.getByTestId("svc-dlv-url").fill("http://youtube.com/watch?v=abc123456");
    await pp.getByTestId("svc-dlv-link-add").click();
    await expect(pp.getByTestId("svc-err")).toBeVisible();
    await pp.getByTestId("svc-dlv-url").fill("https://evil.example.com/x.pdf");
    await pp.getByTestId("svc-dlv-link-add").click();
    await expect(pp.getByTestId("svc-err")).toBeVisible();

    log("อัปโหลด PDF จริง + ลิงก์ที่อนุญาต → ส่งมอบ");
    await pp.getByTestId("svc-dlv-label").fill("บันทึกภาษีโอน");
    await pp.getByTestId("svc-dlv-input").setInputFiles({ name: "tax-memo.pdf", mimeType: "application/pdf", buffer: pdf() });
    await expect(pp.getByTestId("svc-deliverable").filter({ hasText: "บันทึกภาษีโอน" })).toHaveCount(1, { timeout: 60_000 });
    await pp.getByTestId("svc-dlv-url").fill("https://drive.google.com/file/d/abc123/view");
    await pp.getByTestId("svc-dlv-link-add").click();
    await expect(pp.getByTestId("svc-deliverable")).toHaveCount(2, { timeout: 60_000 });
    await cp.goto(`/my-services/${orderId}`);
    await expect(cp.getByTestId("svc-deliverables-section")).toHaveCount(0);       // ลูกค้ายังไม่เห็นก่อนส่งมอบ
    const cc = await userClient(cust.email, cust.password);
    expect((await cc.from("service_deliverables").select("id").eq("order_id", orderId)).data ?? []).toHaveLength(0);   // RLS กันด้วย
    await expect(pp.getByTestId("svc-deliver-btn")).toBeEnabled();
    await pp.getByTestId("svc-deliver-btn").click();
    await status(pp, "ready_for_inspection");

    log("ลูกค้าเห็นไฟล์หลังส่งมอบ และยืนยันรับ");
    await cp.goto(`/my-services/${orderId}`);
    await expect(cp.getByTestId("svc-deliverable")).toHaveCount(2);
    await expect(cp.getByTestId("svc-report-section").getByTestId("rep-summary")).toContainText("สรุปภาษีโอน");
    expect((await cc.from("service_deliverables").select("id").eq("order_id", orderId)).data).toHaveLength(2);
    const href = await cp.locator('[data-testid="svc-deliverable"][data-kind="file"] a').first().getAttribute("href");
    const dl = await fetch(href!);
    expect(dl.status).toBe(200);
    expect((await dl.arrayBuffer()).byteLength).toBeGreaterThan(3000);
    await expect(cp.getByTestId("rep-score")).toHaveCount(0);                    // ไม่มีคะแนนในโหมดไฟล์
    await cp.getByTestId("svc-sign-name").fill("QA ลูกค้า");
    await cp.getByTestId("svc-confirm-delivery-btn").click();
    await status(cp, "closed");
  } finally {
    await sb.from("service_types").update({ active: orig.active, audience: orig.audience, price_mode: orig.price_mode, base_price: orig.base_price, warranty_days: orig.warranty_days, fee_pct: orig.fee_pct }).eq("code", CODE);
    if (orderId) { const { data: f } = await sb.storage.from("service-deliverables").list(orderId); if (f?.length) await sb.storage.from("service-deliverables").remove(f.map((x) => `${orderId}/${x.name}`)); }
    for (const u of [cust, provUser, admin, payer]) await purgeServices(u.id);
    for (const u of [cust, provUser, admin, payer]) await u.cleanup();
  }
});
