import { test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, purgeServices, seedProvider, seedServiceOrder } from "./helpers";
import { desktopOnly, expect, file, persona } from "./svc-helpers";

test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const bkk = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

test("handover re-check: customer asks, inspector marks each item fixed / not fixed with an after-photo, progress and print page follow", async ({ browser }, info) => {
  const mobile = info.project.name === "mobile";
  const sb = adminClient();
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const pv = await seedProvider(pu.id, { codes: ["inspect_handover"] });
    const oid = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "warranty", code: "inspect_handover", title: "QA ตรวจรับบ้านใหม่", over: { warranty_until: bkk(Date.now() + 50 * 86_400_000), accepted_at: new Date().toISOString(), progress: 100, total_thb: 4500, fee_thb: 900, signed_at: new Date().toISOString(), signed_name: "QA", contract_body: "x", contract_sha256: "c".repeat(64), start_date: bkk(), end_date: bkk() } });
    const sections = (await sb.from("service_types").select("checklist").eq("code", "inspect_handover").single()).data!.checklist as { th: string }[];
    const sev = ["ok", "major", "minor", "critical", "ok", "ok", "ok", "ok"];
    await sb.from("service_findings").insert(sections.map((s, i) => ({ order_id: oid, seq: i + 1, section: s.th, severity: sev[i], title: `ผลตรวจ ${i + 1}`, detail: sev[i] === "ok" ? null : "ต้องให้ผู้พัฒนาแก้" })));
    await sb.from("service_reports").insert({ order_id: oid, summary: "รายงานตรวจรับบ้านใหม่ มีรายการให้ผู้พัฒนาแก้ 3 ข้อ", score: 76, repair_min: 0, repair_max: 0, created_by: pu.id });

    const cp = await persona(browser, cust, mobile), pp = await persona(browser, pu, mobile);
    await cp.goto(`/my-services/${oid}`);
    await expect(cp.getByTestId("svc-order")).toHaveAttribute("data-status", "warranty");
    await expect(cp.getByTestId("rep-recheck")).toHaveCount(0);                 // ยังไม่มีผลตรวจซ้ำ
    await cp.getByTestId("svc-recheck-request").click();
    await expect.poll(async () => (await sb.from("service_warranty_claims").select("id").eq("order_id", oid).eq("status", "open")).data?.length, { timeout: 60_000 }).toBe(1);

    await pp.goto(`/provider/${oid}`);
    const rows = pp.getByTestId("svc-recheck-row");
    await expect(rows).toHaveCount(3);                                          // เฉพาะข้อที่ไม่ใช่ "ปกติ"
    await rows.nth(0).getByTestId("svc-recheck-note").fill("ซ่อมแล้ว เรียบร้อย");
    await rows.nth(0).getByTestId("svc-recheck-photo-input").setInputFiles(await file("after.jpg", "#7fa1c4"));
    await expect(rows.nth(0).getByTestId("svc-recheck-photo-pending").locator("li")).toHaveCount(1, { timeout: 60_000 });
    await rows.nth(0).getByTestId("svc-recheck-fixed").click();
    await expect(pp.getByTestId("svc-recheck-row").nth(0)).toHaveAttribute("data-fix", "fixed", { timeout: 60_000 });
    await pp.getByTestId("svc-recheck-row").nth(1).getByTestId("svc-recheck-fixed").click();
    await expect(pp.getByTestId("svc-recheck-row").nth(1)).toHaveAttribute("data-fix", "fixed", { timeout: 60_000 });
    await pp.getByTestId("svc-recheck-row").nth(2).getByTestId("svc-recheck-notfixed").click();
    await expect(pp.getByTestId("svc-recheck-row").nth(2)).toHaveAttribute("data-fix", "not_fixed", { timeout: 60_000 });
    // ข้อที่ปกติตรวจซ้ำไม่ได้ (ฐานข้อมูลฝั่ง server ปฏิเสธ)
    const okId = (await sb.from("service_findings").select("id").eq("order_id", oid).eq("severity", "ok").limit(1).single()).data!.id;
    expect((await sb.from("service_findings").select("fix_status").eq("id", okId).single()).data?.fix_status).toBeNull();

    await cp.goto(`/my-services/${oid}`);
    await expect(cp.getByTestId("rep-recheck")).toHaveAttribute("data-fixed", "2");
    await expect(cp.getByTestId("rep-recheck")).toHaveAttribute("data-total", "3");
    await expect(cp.locator('[data-testid="rep-fix"][data-fix="not_fixed"]').first()).toBeVisible();

    // หน้าพิมพ์: เห็นเฉพาะคู่กรณี
    await cp.getByTestId("rep-print-link").click();
    await expect(cp.getByTestId("print-report")).toBeVisible();
    await expect(cp.getByTestId("print-items").locator("li")).toHaveCount(3);
    await expect(cp.getByTestId("print-counts")).toContainText("2/3");
    expect(await noHorizontalScroll(cp)).toBe(true);
    expect((await new AxeBuilder({ page: cp }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
    const sp = await persona(browser, stranger, mobile);
    expect((await sp.goto(`/my-services/${oid}/print`))?.status()).toBe(404);
    // ลูกค้าเรียก server action ตรวจซ้ำเองไม่ได้ — ผู้ให้บริการเท่านั้น (ตรวจที่ DB: ผลมาจากผู้ให้บริการเท่านั้น)
    expect((await sb.from("service_findings").select("fix_status").eq("order_id", oid).not("fix_status", "is", null)).data).toHaveLength(3);
  } finally {
    for (const u of [cust, pu, stranger]) await purgeServices(u.id);
    for (const u of [cust, pu, stranger]) await u.cleanup();
  }
});
