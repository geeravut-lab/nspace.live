import { test } from "@playwright/test";
import { adminClient, createTempUser, deleteListings, purgeServices, seedListing, seedProvider, seedServiceOrder } from "./helpers";
import { desktopOnly, expect, log, persona } from "./svc-helpers";

test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const bkk = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

test("12-G: handyman from a repair request closes it with the cost; housewarming books from the auspicious calendar; rental management sees the lease overview", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const tenant = await createTempUser({ admin: false, roles: ["customer"] });
  const prov = await createTempUser({ admin: false, roles: ["customer", "provider"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  const codes = ["handyman", "housewarming", "rental_mgmt"];
  const orig = (await sb.from("service_types").select("code, active, audience, price_mode, base_price, unit_th, unit_en").in("code", codes)).data!;
  let listingId = "";
  try {
    await sb.from("service_types").update({ active: true, audience: "public", price_mode: "per_unit", base_price: 600, unit_th: "ชั่วโมง", unit_en: "hour" }).eq("code", "handyman");
    await sb.from("service_types").update({ active: true, audience: "public", price_mode: "fixed", base_price: 15900 }).eq("code", "housewarming");
    await sb.from("service_types").update({ active: true, audience: "public", price_mode: "fixed", base_price: 3000 }).eq("code", "rental_mgmt");
    const l = await seedListing({ ownerId: owner.id, title: "QA บ้านเช่าบริหาร", offers: [{ type: "rent", price: 15000 }] });
    listingId = l.id;
    const now = new Date().toISOString();
    const c = (await sb.from("contracts").insert({ listing_id: l.id, owner_id: owner.id, tenant_id: tenant.id, rent_thb: 15000, deposit_thb: 30000, start_date: bkk(-60 * 86_400_000 + Date.now()), end_date: bkk(Date.now() + 300 * 86_400_000), due_day: 5, status: "signed", terms_hash: "d".repeat(64), owner_signed_at: now, owner_signed_name: "QA owner", tenant_signed_at: now, tenant_signed_name: "QA tenant" }).select("id")).data![0].id as string;
    await sb.from("rent_invoices").insert([{ contract_id: c, period: bkk(Date.now() - 40 * 86_400_000).slice(0, 8) + "01", due_date: bkk(Date.now() - 30 * 86_400_000), amount_thb: 15000, status: "paid", paid_at: now }, { contract_id: c, period: bkk().slice(0, 8) + "01", due_date: bkk(Date.now() - 3 * 86_400_000), amount_thb: 15000, status: "issued" }]);
    const mk = async (title: string, detail: string) => (await sb.from("maintenance_requests").insert({ contract_id: c, listing_id: l.id, tenant_id: tenant.id, owner_id: owner.id, title, detail }).select("id")).data![0].id as string;
    const rep1 = await mk("QA ก๊อกน้ำห้องน้ำรั่ว", "น้ำหยดตลอดเวลาใต้อ่างล้างหน้า");
    const rep2 = await mk("QA หลอดไฟห้องนั่งเล่นขาด", "เปลี่ยนหลอดไม่ได้เพราะเพดานสูง");
    const pv = await seedProvider(prov.id, { codes: ["handyman", "rental_mgmt"] });

    log("5.8 ช่างด่วนจากคำขอแจ้งซ่อม");
    const tp = await persona(browser, tenant);
    await tp.goto(`/contracts/${c}`);
    await expect(tp.getByTestId("contract-services")).toBeVisible();
    await tp.locator(`a[href="/services/handyman?repair=${rep1}"]`).click();
    await expect(tp.getByTestId("svc-req-from-repair")).toBeVisible();
    await expect(tp.getByTestId("svc-req-desc")).toHaveValue(/น้ำหยดตลอดเวลา/);
    await tp.getByTestId("svc-req-units").fill("2");
    await tp.getByTestId("svc-req-submit").click();
    await tp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/, { timeout: 90_000 });
    const oid = tp.url().split("/").pop()!;
    await expect(tp.getByTestId("svc-repair-link")).toBeVisible();
    expect((await sb.from("maintenance_requests").select("status").eq("id", rep1).single()).data?.status).toBe("in_progress");
    expect((await sb.from("service_orders").select("repair_id, total_thb").eq("id", oid).single()).data).toMatchObject({ repair_id: rep1, total_thb: 1200 });
    // คำขอเดียวเรียกช่างซ้ำไม่ได้ · คนอื่นเรียกจากคำขอของเราไม่ได้
    await tp.goto(`/services/handyman?repair=${rep1}`);
    await expect(tp.getByTestId("svc-req-from-repair")).toHaveCount(0);
    const sp = await persona(browser, stranger);
    await sp.goto(`/services/handyman?repair=${rep2}`);
    await expect(sp.getByTestId("svc-req-from-repair")).toHaveCount(0);
    // ยกเลิกใบงาน → คำขอแจ้งซ่อมกลับเป็น "เปิด"
    await tp.goto(`/my-services/${oid}`);
    await tp.getByTestId("svc-cancel-open").click();
    await tp.getByTestId("svc-cancel-confirm").click();
    await expect(tp.getByTestId("svc-order")).toHaveAttribute("data-status", "cancelled");
    expect((await sb.from("maintenance_requests").select("status").eq("id", rep1).single()).data?.status).toBe("open");
    // งานที่ส่งมอบแล้ว → ผู้เช่ายืนยันรับ → คำขอแจ้งซ่อมปิดพร้อมค่าใช้จ่าย
    const done = await seedServiceOrder({ customerId: tenant.id, providerId: pv, status: "ready_for_inspection", code: "handyman", title: "QA ช่างด่วน", over: { repair_id: rep2, total_thb: 1800, fee_pct: 20, fee_thb: 360, warranty_days: 0, progress: 100, ready_at: now, listing_id: l.id, signed_at: now, signed_name: "QA", contract_body: "x", contract_sha256: "e".repeat(64), start_date: bkk(), end_date: bkk() } });
    await tp.goto(`/my-services/${done}`);
    await tp.getByTestId("svc-sign-name").fill("QA ผู้เช่า");
    await tp.getByTestId("svc-confirm-delivery-btn").click();
    await expect(tp.getByTestId("svc-order")).toHaveAttribute("data-status", "closed");
    const rr = (await sb.from("maintenance_requests").select("status, cost_thb, resolved_at").eq("id", rep2).single()).data!;
    expect([rr.status, Number(rr.cost_thb), rr.resolved_at !== null]).toEqual(["resolved", 1800, true]);

    log("4.5 ฤกษ์ขึ้นบ้านใหม่");
    const ap = await persona(browser, stranger);
    await ap.goto("/auspicious?purpose=move_in");
    const book = ap.getByTestId("au-book").first();
    await expect(book).toBeVisible();
    const href = await book.getAttribute("href");
    const date = /date=(\d{4}-\d{2}-\d{2})/.exec(href!)![1];
    await book.click();
    await expect(ap.getByTestId("svc-req-from-ausp")).toBeVisible();
    await expect(ap.getByTestId("svc-req-date")).toHaveValue(date);
    await ap.goto("/services/housewarming?date=2020-01-01");                    // วันย้อนหลังไม่เติมให้
    await expect(ap.getByTestId("svc-req-from-ausp")).toHaveCount(0);
    await expect(ap.getByTestId("svc-ausp-link")).toBeVisible();                // ลิงก์ไปดูฤกษ์จากหน้าบริการ
    await ap.goto("/auspicious?purpose=transfer");
    await expect(ap.getByTestId("au-book")).toHaveCount(0);                     // ฤกษ์โอนไม่ใช่พิธีขึ้นบ้านใหม่

    log("6.4 บริหารทรัพย์เช่า");
    const op = await persona(browser, owner);
    await op.goto(`/contracts/${c}`);
    await expect(op.getByTestId("contract-manage-cta")).toHaveAttribute("href", `/services/rental_mgmt?listing=${l.id}`);
    await tp.goto(`/contracts/${c}`);
    await expect(tp.getByTestId("contract-manage-cta")).toHaveCount(0);        // ผู้เช่าขอผู้จัดการแทนเจ้าของไม่ได้
    const mine = await seedServiceOrder({ customerId: owner.id, providerId: pv, status: "in_progress", code: "rental_mgmt", title: "QA ผู้จัดการห้องเช่า", over: { listing_id: l.id, signed_at: now, signed_name: "QA", contract_body: "x", contract_sha256: "f".repeat(64), start_date: bkk(), end_date: bkk(Date.now() + 29 * 86_400_000), progress: 10 } });
    await op.goto(`/my-services/${mine}`);
    await expect(op.getByTestId("svc-rental")).toBeVisible();
    await expect(op.getByTestId("svc-rental-invoices").locator("li")).toHaveCount(2);
    await expect(op.getByTestId("svc-rental-invoices").locator('li[data-status="paid"]')).toHaveCount(1);
    await expect(op.getByTestId("svc-rental-invoices")).toContainText("เลยกำหนด");
    await expect(op.getByTestId("svc-rental-repairs")).toContainText("QA ก๊อกน้ำห้องน้ำรั่ว");
    await expect(op.getByTestId("svc-rental")).not.toContainText("QA tenant");   // ไม่เปิดเผยตัวผู้เช่า
    const pp = await persona(browser, prov);
    await pp.goto(`/provider/${mine}`);
    await expect(pp.getByTestId("svc-rental")).toBeVisible();
    // ยังไม่เซ็นสัญญาบริการ → ผู้ให้บริการยังไม่เห็นข้อมูลการเช่า
    const early = await seedServiceOrder({ customerId: owner.id, providerId: pv, status: "matched", code: "rental_mgmt", title: "QA ผู้จัดการ (ยังไม่เซ็น)", over: { listing_id: l.id, total_thb: 3000 } });
    await pp.goto(`/provider/${early}`);
    await expect(pp.getByTestId("svc-order")).toBeVisible();
    await expect(pp.getByTestId("svc-rental")).toHaveCount(0);
    // ใบงานของทรัพย์ที่ไม่มีสัญญาของเจ้าของใบงาน (คนอื่น) → ไม่แสดงสัญญาของคนอื่น
    const foreign = await seedServiceOrder({ customerId: stranger.id, providerId: pv, status: "in_progress", code: "rental_mgmt", title: "QA ใบงานทรัพย์คนอื่น", over: { listing_id: l.id, signed_at: now, signed_name: "QA", contract_body: "x", contract_sha256: "a".repeat(64), start_date: bkk(), end_date: bkk() } });
    await sp.goto(`/my-services/${foreign}`);
    await expect(sp.getByTestId("svc-order")).toBeVisible();
    await expect(sp.getByTestId("svc-rental")).toHaveCount(0);
  } finally {
    for (const o of orig) await sb.from("service_types").update({ active: o.active, audience: o.audience, price_mode: o.price_mode, base_price: o.base_price, unit_th: o.unit_th, unit_en: o.unit_en }).eq("code", o.code);
    for (const u of [owner, tenant, prov, stranger]) await purgeServices(u.id);
    if (listingId) { await sb.from("maintenance_requests").delete().eq("listing_id", listingId); await sb.from("contracts").delete().eq("listing_id", listingId); await deleteListings([listingId]); }
    for (const u of [owner, tenant, prov, stranger]) await u.cleanup();
  }
});
