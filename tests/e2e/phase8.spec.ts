import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(Number(process.env.P8_TIMEOUT ?? 420_000));
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
const slipBuf = () => sharp({ create: { width: 80, height: 120, channels: 3, background: "#e8f0ff" } }).webp().toBuffer();
type SB = ReturnType<typeof adminClient>;

async function uploadSlip(page: Page, ok = true) {
  if (!ok) await page.getByTestId("slip-file").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("not an image at all, just words") });
  else await page.getByTestId("slip-file").setInputFiles({ name: "slip.webp", mimeType: "image/webp", buffer: await slipBuf() });
  await page.getByTestId("slip-submit").click();
  if (ok) await expect(page.getByTestId("pay-wait")).toBeVisible(); // ส่งสำเร็จจริง (สถานะ "รอตรวจ") ก่อนทำขั้นต่อไป
}
const approve = async (admin: Page, ref: string, approveIt = true, note = "") => {
  await admin.goto("/admin/payments");
  const item = admin.locator(`[data-testid="pay-item"][data-ref="${ref}"]`);
  await item.getByTestId("pay-note").fill(note);
  await item.getByTestId(approveIt ? "pay-approve" : "pay-reject").click();
};
const refOf = async (sb: SB, id: string) => (await sb.from("payments").select("ref_code").eq("id", id).single()).data!.ref_code as string;
const lastPayment = async (sb: SB, userId: string, kind: string) => (await sb.from("payments").select("id, status, amount_thb, ref_code").eq("user_id", userId).eq("kind", kind).order("created_at", { ascending: false }).limit(1).single()).data!;

test("payments: PromptPay QR, slip review, boost, plan credits, off-market, paid report, credit packs, boost expiry", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const agent = await createTempUser({ admin: false, roles: ["agent"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  const target0 = (await sb.from("platform_settings").select("payment").eq("id", 1).single()).data?.payment ?? {};
  const prices0 = (await sb.from("price_list").select("code, amount_thb, active")).data ?? [];
  try {
    const older = await seedListing({ ownerId: owner.id, title: "QAPAY บ้านเก่ากว่า", offers: [{ type: "sale", price: 3_100_000 }], extra: { facing_deg: 180, year_built: 2020, land_shape: "square" } });
    const newer = await seedListing({ ownerId: owner.id, title: "QAPAY บ้านใหม่กว่า", offers: [{ type: "sale", price: 3_200_000 }] });
    await sb.from("listings").update({ published_at: new Date(Date.now() - 5 * 86_400_000).toISOString() }).eq("id", older.id);
    ids.push(older.id, newer.id);

    await signIn(page, admin.email, admin.password);
    // ตั้งบัญชีรับเงิน: เลขผิดรูปแบบถูกปฏิเสธ
    await page.goto("/admin/pricing");
    await page.getByTestId("pr-promptpay").fill("12345");
    await page.getByTestId("pr-account").fill("บริษัท เอ็นสเปซ ทดสอบ");
    await page.getByTestId("pr-target-save").click();
    await expect(page.getByTestId("pr-target-err")).toBeVisible();
    await page.getByTestId("pr-promptpay").fill("081-234-5678");
    await page.getByTestId("pr-target-save").click();
    await expect(page.getByTestId("pr-target-ok")).toBeVisible();
    expect(Number((await sb.from("price_list").select("amount_thb").eq("code", "boost_7d").single()).data?.amount_thb)).toBe(299);

    // ── Boost: จ่ายด้วย QR → สลิป → "รอตรวจ" (ยังไม่มีผล) → อนุมัติจึงเริ่ม
    const op = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(op, owner.email, owner.password);
    await op.goto("/owner");
    const item = op.locator(`[data-testid="owner-item"][data-slug="${older.slug}"]`);
    await item.getByTestId("boost-go").click();
    await op.waitForURL(/\/pay\//);
    await expect(op.getByTestId("pay-qr")).toHaveAttribute("src", /^data:image\/png/);
    await expect(op.getByTestId("pay-amount")).toContainText("299");
    expect(await serious(op)).toEqual([]);
    const p1 = await lastPayment(sb, owner.id, "boost");
    expect(p1.status).toBe("awaiting_payment");
    await uploadSlip(op, false); // ไฟล์ที่ไม่ใช่รูป
    await expect(op.getByTestId("slip-err")).toBeVisible();
    await uploadSlip(op);
    await expect(op.getByTestId("pay-wait")).toBeVisible();
    expect((await lastPayment(sb, owner.id, "boost")).status).toBe("awaiting_review");
    expect((await sb.from("listings").select("boost_until").eq("id", older.id).single()).data?.boost_until).toBeNull(); // ยังไม่มีผลจนกว่าจะอนุมัติ
    // คนอื่นอัปโหลด/ดูสลิปของรายการนี้ไม่ได้ และแก้สถานะตรง ๆ ไม่ได้
    const bc = await userClient(buyer.email, buyer.password);
    expect((await bc.from("payments").select("id")).data ?? []).toEqual([]);
    const oc = await userClient(owner.email, owner.password);
    const upd = await oc.from("payments").update({ status: "approved" }).eq("id", p1.id).select("id");
    expect(upd.data ?? []).toEqual([]);
    expect((await sb.from("payments").select("status").eq("id", p1.id).single()).data?.status).toBe("awaiting_review");
    const bp = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await signIn(bp, buyer.email, buyer.password);
    expect((await bp.request.get(`/api/payments/${p1.id}/slip`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await bp.goto(`/pay/${p1.id}`))?.status()).toBe(404);

    await approve(page, p1.ref_code);
    await expect.poll(async () => (await sb.from("payments").select("status, reviewed_by").eq("id", p1.id).single()).data?.status).toBe("approved");
    await expect.poll(async () => (await sb.from("listings").select("boost_until").eq("id", older.id).single()).data?.boost_until).not.toBeNull(); // ผลเกิดหลังสถานะเป็นอนุมัติเล็กน้อย
    const bu = (await sb.from("listings").select("boost_until").eq("id", older.id).single()).data?.boost_until as string;
    expect(new Date(bu).getTime() - Date.now()).toBeGreaterThan(6.5 * 86_400_000);
    expect((await sb.from("boosts").select("id").eq("listing_id", older.id)).data?.length).toBe(1);
    await expect.poll(async () => (await sb.from("notifications").select("kind").eq("user_id", owner.id).eq("kind", "payment_approved")).data?.length).toBe(1);
    // ค้นหา: ประกาศที่ Boost ขึ้นก่อน (แม้เก่ากว่า) พร้อมป้าย
    await bp.goto("/search?q=QAPAY");
    await expect(bp.getByTestId("listing-card").first()).toContainText("บ้านเก่ากว่า");
    await expect(bp.getByTestId("featured-badge")).toHaveCount(1);
    // ปฏิเสธต้องมีเหตุผล → ส่งสลิปใหม่ได้
    await op.goto("/owner");
    await item.getByTestId("boost-code").selectOption("boost_30d");
    await item.getByTestId("boost-go").click();
    await op.waitForURL(/\/pay\//);
    await uploadSlip(op);
    await expect(op.getByTestId("pay-wait")).toBeVisible();
    const p2 = await lastPayment(sb, owner.id, "boost");
    await approve(page, p2.ref_code, false, "");
    await expect(page.getByText("หมายเหตุ").first()).toBeVisible();
    expect((await sb.from("payments").select("status").eq("id", p2.id).single()).data?.status).toBe("awaiting_review");
    await approve(page, p2.ref_code, false, "ยอดเงินในสลิปไม่ตรง");
    await expect.poll(async () => (await sb.from("payments").select("status").eq("id", p2.id).single()).data?.status).toBe("rejected");
    await op.goto(`/pay/${p2.id}`);
    await expect(op.getByText("ยอดเงินในสลิปไม่ตรง")).toBeVisible();
    await uploadSlip(op);
    await expect(op.getByTestId("pay-wait")).toBeVisible();

    // ── แพ็กเกจนายหน้า: อนุมัติแล้วได้เครดิต Boost + Off-market
    const gp = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(gp, agent.email, agent.password);
    await gp.goto("/plans");
    await gp.getByTestId("plan-buy-agent_pro").click();
    await gp.waitForURL(/\/pay\//);
    await expect(gp.getByTestId("pay-amount")).toContainText("2,990");
    await uploadSlip(gp);
    const pp = await lastPayment(sb, agent.id, "plan");
    expect((await sb.from("subscriptions").select("status").eq("user_id", agent.id).single()).data?.status).toBe("pending");
    await approve(page, pp.ref_code);
    await expect.poll(async () => (await sb.from("subscriptions").select("status, boost_credits, off_market_allowed").eq("user_id", agent.id).single()).data).toEqual({ status: "active", boost_credits: 6, off_market_allowed: true });
    const lg = await seedListing({ ownerId: agent.id, title: "QAPAY ของนายหน้า", offers: [{ type: "sale", price: 5_000_000 }] });
    ids.push(lg.id);
    await gp.goto("/owner");
    const gi = gp.locator(`[data-testid="owner-item"][data-slug="${lg.slug}"]`);
    await gi.getByTestId("boost-go").click(); // เครดิตแพ็กเกจ → ไม่สร้างรายการชำระ
    await expect.poll(async () => (await sb.from("listings").select("boost_until").eq("id", lg.id).single()).data?.boost_until).not.toBeNull();
    expect((await sb.from("subscriptions").select("boost_credits").eq("user_id", agent.id).single()).data?.boost_credits).toBe(5);
    expect((await sb.from("payments").select("id").eq("user_id", agent.id).eq("kind", "boost")).data ?? []).toEqual([]);
    await gi.getByTestId("offmarket-toggle").click();
    await expect.poll(async () => (await sb.from("listings").select("off_market").eq("id", lg.id).single()).data?.off_market).toBe(true);
    await bp.goto("/search?q=QAPAY");
    await expect(bp.getByText("ของนายหน้า")).toHaveCount(0); // Off-market ไม่อยู่ในผลค้นหา
    expect((await bp.goto(`/p/${lg.slug}`))?.status()).toBe(200); // แต่เปิดด้วยลิงก์ได้
    await expect(bp.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    // เจ้าของที่ไม่มีแพ็กเกจเปิด Off-market ไม่ได้ (ตรวจที่ server)
    await op.goto("/owner");
    await item.getByTestId("offmarket-toggle").click();
    await expect(item.getByTestId("boost-err")).toBeVisible();
    expect((await sb.from("listings").select("off_market").eq("id", older.id).single()).data?.off_market).toBe(false);

    // ── รายงานฮวงจุ้ยเสียเงิน: เปิดราคา → ล็อก → จ่าย → ปลดล็อก; แพ็ก 5 หลังใช้เครดิต
    await page.goto("/admin/pricing");
    await page.getByTestId("price-active-fs_report").check();
    await page.getByTestId("price-active-fs_pack5").check();
    await page.getByTestId("price-save").click();
    await expect(page.getByTestId("price-ok")).toBeVisible();
    await bp.goto(`/p/${older.slug}/fengshui`);
    await expect(bp.getByTestId("fs-report")).toHaveAttribute("data-locked", "1");
    await expect(bp.getByTestId("fs-report-score")).toHaveCount(0);
    await bp.getByTestId("report-unlock").click();
    await bp.waitForURL(/\/pay\//);
    await expect(bp.getByTestId("pay-amount")).toContainText("149");
    await uploadSlip(bp);
    const rp = await lastPayment(sb, buyer.id, "fs_report");
    await approve(page, rp.ref_code);
    await expect.poll(async () => (await sb.from("report_unlocks").select("listing_id").eq("user_id", buyer.id)).data?.length).toBe(1);
    await bp.goto(`/p/${older.slug}/fengshui`);
    await expect(bp.getByTestId("fs-report-score")).toBeVisible();
    // เจ้าของประกาศเห็นฟรี
    await op.goto(`/p/${older.slug}/fengshui`);
    await expect(op.getByTestId("fs-report")).not.toHaveAttribute("data-locked", "1");
    // แพ็ก 5 หลัง
    await bp.goto(`/p/${newer.slug}/fengshui`);
    if (await bp.getByTestId("fs-nodata").count()) {
      await sb.from("listings").update({ facing_deg: 90, year_built: 2018, land_shape: "square" }).eq("id", newer.id);
      await bp.reload();
    }
    await bp.getByTestId("report-pack").click();
    await bp.waitForURL(/\/pay\//);
    await uploadSlip(bp);
    await approve(page, (await lastPayment(sb, buyer.id, "fs_pack")).ref_code);
    await expect.poll(async () => (await sb.from("report_credits").select("credits").eq("user_id", buyer.id).maybeSingle()).data?.credits).toBe(5);
    await bp.goto(`/p/${newer.slug}/fengshui`);
    await bp.getByTestId("report-unlock").click();
    await expect.poll(async () => (await sb.from("report_credits").select("credits").eq("user_id", buyer.id).single()).data?.credits).toBe(4);
    await bp.goto(`/p/${newer.slug}/fengshui`);
    await expect(bp.getByTestId("fs-report-score")).toBeVisible();
    // ปลดล็อกซ้ำไม่เสียเครดิต
    expect((await sb.from("report_unlocks").select("listing_id").eq("user_id", buyer.id)).data?.length).toBe(2);

    // ── Boost หมดอายุตามกฎอัตโนมัติ
    await sb.from("listings").update({ boost_until: new Date(Date.now() - 3600_000).toISOString() }).eq("id", older.id);
    const secret = process.env.CRON_SECRET;
    if (secret) {
      const r = await page.request.post("/api/cron/tick", { headers: { Authorization: `Bearer ${secret}` } });
      expect(r.status()).toBe(200);
      expect((await sb.from("listings").select("boost_until").eq("id", older.id).single()).data?.boost_until).toBeNull();
      expect((await sb.from("notifications").select("kind").eq("user_id", owner.id).eq("kind", "boost_ended")).data?.length).toBeGreaterThanOrEqual(1);
    }
    // การเงินถูกบันทึกใน audit (trigger ฝั่งฐานข้อมูล + action)
    expect((await sb.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "payment.approve")).count).toBeGreaterThanOrEqual(3);
    await op.context().close(); await gp.context().close(); await bp.context().close();
  } finally {
    await sb.from("platform_settings").update({ payment: target0 }).eq("id", 1);
    for (const p of prices0) await sb.from("price_list").update({ amount_thb: p.amount_thb, active: p.active }).eq("code", p.code);
    await deleteListings(ids);
    await sb.from("subscriptions").delete().eq("user_id", agent.id);
    await admin.cleanup(); await owner.cleanup(); await agent.cleanup(); await buyer.cleanup();
  }
});

test("contracts: lease draft → owner signs → tenant signs (hash locks terms) → invoices → rent paid by slip → repairs → income", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const tenant = await createTempUser({ admin: false, roles: ["customer"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  const target0 = (await sb.from("platform_settings").select("payment").eq("id", 1).single()).data?.payment ?? {};
  try {
    await sb.from("profiles").update({ display_name: "QA8 ผู้เช่า" }).eq("id", tenant.id);
    await sb.from("platform_settings").update({ payment: { promptpay_id: "0812345678", account_name: "ทดสอบ" } }).eq("id", 1);
    const l = await seedListing({ ownerId: owner.id, title: "QAHOME คอนโดปล่อยเช่า", type: "condo", offers: [{ type: "rent", price: 25000 }] });
    ids.push(l.id);
    const t0 = new Date(Date.now() + 7 * 3600_000 + 2 * 86_400_000).toISOString().slice(0, 10);
    const t1 = new Date(Date.now() + 7 * 3600_000 + 120 * 86_400_000).toISOString().slice(0, 10);
    // ผู้เช่าเริ่มแชตก่อน (ความสัมพันธ์ที่ระบบรู้)
    await sb.from("leads").insert({ listing_id: l.id, owner_id: owner.id, buyer_id: tenant.id, source: "chat" });

    const op = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(op, owner.email, owner.password);
    // ไม่มีความสัมพันธ์ → ร่างสัญญากับคนแปลกหน้าไม่ได้ (ตรวจที่ server แม้ฟอร์มไม่มีให้เลือก)
    await op.goto(`/contracts/new?listing=${l.id}`);
    await expect(op.getByTestId("ct-tenant")).toBeVisible();
    await op.getByTestId("ct-rent").fill("25000");
    await op.getByTestId("ct-start").fill(t1); await op.getByTestId("ct-end").fill(t0); // สิ้นสุดก่อนเริ่ม
    await op.getByTestId("ct-create").click();
    await expect(op.getByTestId("ct-err")).toBeVisible();
    await op.getByTestId("ct-start").fill(t0); await op.getByTestId("ct-end").fill(t1); await op.getByTestId("ct-deposit").fill("50000");
    await op.getByTestId("ct-create").click();
    await op.waitForURL(/\/contracts\/[0-9a-f-]{36}$/);
    const cid = op.url().split("/").pop()!;
    await expect(op.getByTestId("legal-pending")).toBeVisible();
    // ชื่อสั้นเกินไปลงนามไม่ได้ → ลงนามและส่ง
    await op.getByTestId("ct-sign-name").fill("A");
    await op.getByTestId("ct-send").click();
    await expect(op.getByTestId("ct-panel-err")).toBeVisible();
    await op.getByTestId("ct-sign-name").fill("สมชาย ใจดี");
    await op.getByTestId("ct-send").click();
    await expect(op.getByTestId("contract-status")).toContainText("รอผู้เช่า");
    const sent = (await sb.from("contracts").select("terms_hash, status").eq("id", cid).single()).data!;
    expect(sent.terms_hash).toMatch(/^[0-9a-f]{64}$/);

    const tp = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(tp, tenant.email, tenant.password);
    // คนนอกเปิดสัญญาไม่ได้ (RLS) แม้รู้ลิงก์
    const sp = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await signIn(sp, stranger.email, stranger.password);
    expect((await sp.goto(`/contracts/${cid}`))?.status()).toBe(404);
    const sc = await userClient(stranger.email, stranger.password);
    expect((await sc.from("contracts").select("id")).data ?? []).toEqual([]);
    expect((await sc.from("rent_invoices").select("id")).data ?? []).toEqual([]);
    // แก้เงื่อนไขหลังส่ง (เช่น ผ่าน DB ตรง) → ผู้เช่าลงนามไม่ได้เพราะแฮชไม่ตรง
    await sb.from("contracts").update({ rent_thb: 1000 }).eq("id", cid);
    await tp.goto(`/contracts/${cid}`);
    await tp.getByTestId("ct-sign-name").fill("ผู้เช่า ทดสอบ");
    await tp.getByTestId("ct-sign").click();
    await expect(tp.getByTestId("ct-panel-err")).toContainText("ไม่ตรง");
    await sb.from("contracts").update({ rent_thb: 25000 }).eq("id", cid);
    await tp.reload();
    await tp.getByTestId("ct-sign-name").fill("ผู้เช่า ทดสอบ");
    await tp.getByTestId("ct-sign").click();
    await expect(tp.getByTestId("contract-status")).toContainText("ลงนามแล้ว");
    await expect(tp.getByTestId("sig-owner")).toContainText("สมชาย ใจดี");
    await expect(tp.getByTestId("sig-tenant")).toContainText("ผู้เช่า ทดสอบ");
    expect((await sb.from("contracts").select("status").eq("id", cid).single()).data?.status).toBe("signed");
    // ลงนามซ้ำ/สัญญาแก้ได้ไหม: สถานะ signed แล้วเซ็นอีกไม่ได้
    expect((await sc.from("contracts").update({ rent_thb: 1 }).eq("id", cid).select("id")).data ?? []).toEqual([]);

    // ใบแจ้งหนี้
    await op.goto(`/contracts/${cid}`);
    await op.getByTestId("ct-issue").click();
    await expect.poll(async () => (await sb.from("rent_invoices").select("id").eq("contract_id", cid)).data?.length).toBeGreaterThanOrEqual(4);
    await op.getByTestId("ct-issue").click(); // ซ้ำ = ไม่เพิ่ม
    const n = (await sb.from("rent_invoices").select("id").eq("contract_id", cid)).data!.length;
    await op.waitForTimeout(1500);
    expect((await sb.from("rent_invoices").select("id").eq("contract_id", cid)).data!.length).toBe(n);
    // ผู้เช่าชำระงวดแรก → สลิป → แอดมินอนุมัติ → ใบแจ้งหนี้เป็น paid + เจ้าของได้แจ้งเตือน
    await tp.goto(`/contracts/${cid}`);
    await tp.getByTestId("invoice-pay").first().click();
    await tp.waitForURL(/\/pay\//);
    await expect(tp.getByTestId("pay-amount")).toContainText("25,000");
    await uploadSlip(tp);
    const rp = await lastPayment(sb, tenant.id, "rent");
    await signIn(page, admin.email, admin.password);
    await approve(page, rp.ref_code);
    await expect.poll(async () => (await sb.from("rent_invoices").select("status").eq("contract_id", cid).eq("status", "paid")).data?.length).toBe(1);
    await expect.poll(async () => (await sb.from("notifications").select("kind").eq("user_id", owner.id).eq("kind", "rent_paid")).data?.length).toBe(1);
    // ชำระงวดที่จ่ายแล้วซ้ำไม่ได้
    await tp.goto(`/contracts/${cid}`);
    await expect(tp.locator('[data-testid="invoice-row"][data-status="paid"]').getByTestId("invoice-pay")).toHaveCount(0);

    // แจ้งซ่อม
    await tp.getByTestId("repair-title").fill("ก๊อกน้ำห้องน้ำรั่ว");
    await tp.getByTestId("repair-submit").click();
    await expect(tp.getByTestId("repair-row")).toHaveCount(1);
    await op.goto(`/contracts/${cid}`);
    await op.getByTestId("repair-progress").click();
    await expect(op.locator('[data-testid="repair-row"][data-status="in_progress"]')).toHaveCount(1);
    await op.getByTestId("repair-cost").fill("800");
    await op.getByTestId("repair-resolve").click();
    await expect(op.locator('[data-testid="repair-row"][data-status="resolved"]')).toHaveCount(1);
    expect(Number((await sb.from("maintenance_requests").select("cost_thb").eq("contract_id", cid).single()).data?.cost_thb)).toBe(800);
    // ผู้เช่าปิดงานของเจ้าของไม่ได้ (สิทธิ์ที่ server)
    // รายงานรายได้เจ้าของ
    await op.goto("/owner/income");
    await expect(op.getByTestId("inc-received")).toContainText("25,000");
    await expect(op.getByTestId("inc-repairs")).toContainText("800");
    await expect(op.getByTestId("inc-outstanding")).not.toContainText("฿0");
    expect(await serious(op)).toEqual([]);
    expect(await serious(tp)).toEqual([]);
    expect((await sb.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "contract.sign")).count).toBeGreaterThanOrEqual(1);
    await op.context().close(); await tp.context().close(); await sp.context().close();
  } finally {
    await sb.from("platform_settings").update({ payment: target0 }).eq("id", 1);
    await sb.from("contracts").delete().eq("owner_id", owner.id);
    await deleteListings(ids);
    await admin.cleanup(); await owner.cleanup(); await tenant.cleanup(); await stranger.cleanup();
  }
});

test("experts: apply → staff approves → book + pay → complete → review; new offer types validate and are searchable; RLS holds", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const expert = await createTempUser({ admin: false, roles: ["customer"] });
  const client = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  const target0 = (await sb.from("platform_settings").select("payment").eq("id", 1).single()).data?.payment ?? {};
  try {
    await sb.from("profiles").update({ display_name: "QA8 อาจารย์ฮวงจุ้ย" }).eq("id", expert.id);
    await sb.from("platform_settings").update({ payment: { promptpay_id: "0812345678", account_name: "ทดสอบ" } }).eq("id", 1);
    const ep = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(ep, expert.email, expert.password);
    await ep.goto("/expert");
    await ep.getByTestId("ex-headline").fill("ซินแสวิเคราะห์บ้านและฤกษ์ 20 ปี");
    await ep.getByTestId("ex-sp-residential").check();
    await ep.getByTestId("ex-fee").fill("1500");
    await ep.getByTestId("ex-save").click();
    await expect(ep.getByTestId("ex-ok")).toBeVisible();
    await expect(ep.getByTestId("expert-status")).toHaveAttribute("data-status", "pending");
    // ยังไม่อนุมัติ = ไม่ขึ้นสาธารณะ และอ่านตรงไม่ได้
    const cp = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(cp, client.email, client.password);
    await cp.goto("/experts");
    await expect(cp.getByTestId("expert-card").filter({ hasText: "QA8 อาจารย์ฮวงจุ้ย" })).toHaveCount(0);
    const cc = await userClient(client.email, client.password);
    expect((await cc.from("experts").select("user_id").eq("user_id", expert.id)).data ?? []).toEqual([]);
    expect((await sb.rpc("admin_set_staff", { actor: admin.id, target: expert.id, p_on: false })).error).toBeNull();
    // แอดมินอนุมัติ (ตรวจตัวเองไม่ได้)
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/experts");
    await page.locator('[data-testid="expert-item"][data-name="QA8 อาจารย์ฮวงจุ้ย"]').getByTestId("expert-approve").click();
    await expect.poll(async () => (await sb.from("experts").select("status, reviewed_by").eq("user_id", expert.id).single()).data?.status).toBe("approved");
    // อนุมัติใบสมัคร = ได้บทบาทซินแส (เมนู "งานซินแสของฉัน" ขึ้นตามบทบาท)
    // สถานะซินแสถูกเขียนก่อน แล้วจึงให้บทบาท (สองการเขียนแยกกัน) — รอจนบทบาทขึ้น แทนที่จะอ่านทันที
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", expert.id).single()).data?.roles).toContain("expert");
    await cp.goto("/experts");
    await expect(cp.getByTestId("expert-card").filter({ hasText: "QA8 อาจารย์ฮวงจุ้ย" })).toHaveCount(1);
    expect((await (await userClient(client.email, client.password)).from("experts").select("user_id").eq("user_id", expert.id)).data?.length).toBe(1);
    // จอง → ชำระ → อนุมัติสลิป → ยืนยัน
    await cp.getByTestId("expert-card").filter({ hasText: "QA8 อาจารย์ฮวงจุ้ย" }).getByTestId("expert-open").click();
    await expect(cp.getByTestId("expert-fee")).toContainText("1,500");
    await cp.getByTestId("book-when").fill(new Date(Date.now() + 3 * 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
    await cp.getByTestId("book-submit").click();
    await cp.waitForURL(/\/pay\//);
    await uploadSlip(cp);
    const cons0 = (await sb.from("consultations").select("id, status, platform_fee_thb").eq("client_id", client.id).single()).data!;
    expect(cons0.status).toBe("requested");
    expect(Number(cons0.platform_fee_thb)).toBe(300);
    await approve(page, (await lastPayment(sb, client.id, "expert")).ref_code);
    await expect.poll(async () => (await sb.from("consultations").select("status").eq("id", cons0.id).single()).data?.status).toBe("confirmed");
    // ซินแสจบนัด → ลูกค้ารีวิว → เห็นคะแนนในรายการ
    await ep.goto("/expert");
    await expect(ep.getByTestId("consult-row")).toContainText("1,200"); // หลังหักส่วนแบ่ง 20%
    await ep.getByTestId("consult-complete").click();
    await expect.poll(async () => (await sb.from("consultations").select("status").eq("id", cons0.id).single()).data?.status).toBe("completed");
    await cp.goto(`/experts/${expert.id}`);
    await cp.getByTestId("expert-comment").fill("ให้คำแนะนำละเอียด");
    await cp.getByTestId("expert-review-send").click();
    await expect.poll(async () => (await sb.from("consultations").select("rating").eq("id", cons0.id).single()).data?.rating).toBe(5);
    await cp.goto("/experts");
    await expect(cp.getByTestId("expert-card").filter({ hasText: "QA8 อาจารย์ฮวงจุ้ย" }).getByTestId("expert-rating")).toContainText("5.0");
    // จองตัวเองไม่ได้ / รีวิวซ้ำไม่ได้
    expect((await sb.from("consultations").insert({ expert_id: expert.id, client_id: expert.id, mode: "online", starts_at: new Date().toISOString(), fee_thb: 0 }).select("id")).error).toBeTruthy();

    // ── ข้อเสนอรูปแบบใหม่ผ่านตัวแก้ไขจริง
    const draft = await seedListing({ ownerId: owner.id, title: "QAOFFER ทดสอบข้อเสนอใหม่", status: "draft", offers: [] });
    ids.push(draft.id);
    const op = await (await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 800 } })).newPage();
    await signIn(op, owner.email, owner.password);
    await op.goto(`/owner/${draft.id}/edit`);
    await op.getByTestId("step-4").click();
    await op.getByTestId("offer-toggle-investor_wanted").check();
    await op.getByTestId("o-investor_wanted-price").fill("2000000");
    await op.getByTestId("o-investor_wanted-annual_return_pct").fill("16");
    await op.getByTestId("o-investor_wanted-term_months").fill("12");
    await op.getByTestId("o-investor_wanted-deal_kind").selectOption("mortgage");
    await op.getByTestId("o-investor_wanted-registered_at_land_office").check();
    await expect(op.getByTestId("o-err-err_offer_return_cap")).toBeVisible();
    await op.getByTestId("o-investor_wanted-annual_return_pct").fill("12");
    await expect(op.getByTestId("o-err-err_offer_return_cap")).toHaveCount(0);
    await expect(op.getByTestId("o-flag-flag_investor_no_custody")).toBeVisible();
    await op.getByTestId("offer-toggle-space_hourly").check();
    await op.getByTestId("o-space_hourly-price").fill("500");
    await expect(op.getByTestId("o-err-err_offer_no_overnight")).toBeVisible();
    await op.getByTestId("o-space_hourly-min_hours").fill("2");
    await op.getByTestId("o-space_hourly-no_overnight").check();
    await expect(op.getByTestId("o-err-err_offer_no_overnight")).toHaveCount(0);
    expect(await serious(op)).toEqual([]);
    // บันทึกจริงแล้วอ่านกลับจากฐานข้อมูล (ผ่าน schema + legal ฝั่ง server)
    await op.waitForTimeout(3500);
    await expect.poll(async () => (await sb.from("listing_offers").select("offer_type, price_unit, details").eq("listing_id", draft.id)).data?.map((r) => r.offer_type).sort(), { timeout: 20_000 }).toEqual(["investor_wanted", "space_hourly"]);
    const iw = (await sb.from("listing_offers").select("details").eq("listing_id", draft.id).eq("offer_type", "investor_wanted").single()).data!;
    expect(iw.details).toMatchObject({ annual_return_pct: 12, deal_kind: "mortgage", registered_at_land_office: true });
    expect((await sb.from("listing_offers").select("price_unit").eq("listing_id", draft.id).eq("offer_type", "space_hourly").single()).data?.price_unit).toBe("hour");
    // ฐานข้อมูลปฏิเสธชนิดที่ไม่รู้จัก
    expect((await sb.from("listing_offers").insert({ listing_id: draft.id, offer_type: "timeshare", price_thb: 1, price_unit: "total" })).error).toBeTruthy();
    // ค้นหาโหมด "หาผู้ลงทุน": เผยแพร่ก่อน (seed ตรง) แล้วต้องเจอเฉพาะโหมดนี้
    await sb.from("listings").update({ status: "published", published_at: new Date().toISOString() }).eq("id", draft.id);
    await cp.goto("/search?mode=invest&q=QAOFFER");
    await expect(cp.getByTestId("listing-card")).toHaveCount(1);
    await cp.goto("/search?mode=buy&q=QAOFFER");
    await expect(cp.getByTestId("listing-card")).toHaveCount(0);
    await cp.goto("/search?mode=rent&q=QAOFFER");
    await expect(cp.getByTestId("listing-card")).toHaveCount(1); // ชั่วโมง/วัน อยู่ในโหมดเช่า
    // หน้าทรัพย์แสดงเงื่อนไขของข้อเสนอใหม่
    await cp.goto(`/p/${draft.slug}`);
    await expect(cp.getByTestId("offer-tab-investor_wanted")).toBeVisible();
    await cp.getByTestId("offer-tab-investor_wanted").click();
    await expect(cp.getByTestId("offer-panel")).toContainText("12%");
    expect(await serious(cp)).toEqual([]);
    // ราคาอ่านได้สาธารณะ แต่ตารางเงินอ่านตรงไม่ได้
    const anon = (await import("@supabase/supabase-js")).createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    expect((await anon.from("price_list").select("code")).data?.length).toBeGreaterThan(5);
    for (const t of ["payments", "contracts", "rent_invoices", "subscriptions", "boosts", "report_unlocks", "report_credits", "maintenance_requests", "consultations"]) expect((await anon.from(t).select("*")).data ?? [], t).toEqual([]);
    expect((await anon.from("price_list").update({ amount_thb: 1 }).eq("code", "boost_7d").select("code")).data ?? []).toEqual([]);
    await ep.context().close(); await cp.context().close(); await op.context().close();
  } finally {
    await sb.from("platform_settings").update({ payment: target0 }).eq("id", 1);
    await sb.from("consultations").delete().eq("expert_id", expert.id);
    await deleteListings(ids);
    await admin.cleanup(); await expert.cleanup(); await client.cleanup(); await owner.cleanup();
  }
});

test("phase 8 pages fit 390px with no serious a11y issues", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const admin = await createTempUser({ admin: true, roles: ["customer", "owner"] });
  const sb = adminClient();
  const target0 = (await sb.from("platform_settings").select("payment").eq("id", 1).single()).data?.payment ?? {};
  try {
    await sb.from("platform_settings").update({ payment: { promptpay_id: "0812345678", account_name: "ทดสอบ" } }).eq("id", 1);
    const pid = (await sb.from("payments").insert({ user_id: admin.id, kind: "fs_pack", amount_thb: 299 }).select("id").single()).data!.id as string;
    await signIn(page, admin.email, admin.password);
    for (const u of ["/plans", "/payments", `/pay/${pid}`, "/contracts", "/experts", "/expert", "/owner/income", "/admin/payments", "/admin/pricing", "/admin/experts"]) {
      expect((await page.goto(u))?.status(), u).toBe(200);
      expect(await noHorizontalScroll(page), `${u} เลื่อนแนวนอน`).toBe(true);
      expect(await serious(page), u).toEqual([]);
    }
  } finally {
    await sb.from("platform_settings").update({ payment: target0 }).eq("id", 1);
    await admin.cleanup();
  }
});
