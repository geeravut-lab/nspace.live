import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, seedProvider, seedServiceOrder, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 45_000 });
test.use({ actionTimeout: 45_000 });
test.setTimeout(600_000);
const DAY = 86_400_000;
const bkk = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const sess = async (browser: Browser, u: { email: string; password: string }, mobile: boolean) => {
  const c = await browser.newContext(mobile ? { locale: "th-TH", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { locale: "th-TH", viewport: { width: 1280, height: 900 } });
  const p = await c.newPage(); await signIn(p, u.email, u.password); return p;
};
const serious = async (p: Page) => (await new AxeBuilder({ page: p }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

test("mobile + desktop: visit-flow states (booking, findings form, report dashboard, payouts, business report) fit the screen and pass a11y", async ({ browser }, info) => {
  const mobile = info.project.name === "mobile";
  const sb = adminClient();
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    const pv = await seedProvider(pu.id, { codes: ["inspect_handover", "pool_care"] });
    const code = "inspect_handover";
    const sections = (await sb.from("service_types").select("checklist").eq("code", code).single()).data!.checklist as { th: string }[];
    const visit = { start_date: bkk(), end_date: bkk(Date.now() + 2 * DAY), warranty_days: 0, fee_pct: 20, total_thb: 3500, fee_thb: 700, deposit_pct: 100, progress_pct: 0, handover_pct: 0, retention_pct: 0 };
    const phases = (id: string, done: boolean) => sb.from("service_phases").insert([{ order_id: id, seq: 1, title: "ตรวจหน้างาน", weight: 70, planned_start: bkk(), planned_end: bkk(), status: done ? "done" : "doing" }, { order_id: id, seq: 2, title: "จัดทำรายงาน", weight: 30, planned_start: bkk(Date.now() + DAY), planned_end: bkk(Date.now() + 2 * DAY), status: done ? "done" : "pending" }]);

    const accepted = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "awaiting_deposit", code, title: "QA รอยืนยันการจอง", over: visit });
    await phases(accepted, false);
    await sb.from("service_milestones").insert({ order_id: accepted, seq: 1, kind: "deposit", label: "deposit", pct: 100, amount_thb: 3500, status: "planned" });

    const working = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "in_progress", code, title: "QA กำลังตรวจ", over: { ...visit, started_at: new Date().toISOString(), progress: 70, signed_at: new Date().toISOString(), signed_name: "QA", contract_body: "x", contract_sha256: "a".repeat(64) } });
    await phases(working, false);
    await sb.from("service_findings").insert([{ order_id: working, seq: 1, section: sections[0].th, severity: "ok", title: "ผนังเรียบร้อย" }, { order_id: working, seq: 2, section: sections[1].th, severity: "major", title: "พื้นกระเบื้องร่อน", cost_min: 3000, cost_max: 6000 }]);

    const done = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "ready_for_inspection", code, title: "QA ส่งมอบรายงาน", over: { ...visit, progress: 100, started_at: new Date().toISOString(), ready_at: new Date().toISOString(), signed_at: new Date().toISOString(), signed_name: "QA", contract_body: "x", contract_sha256: "b".repeat(64) } });
    await phases(done, true);
    const fs = sections.map((s, i) => ({ order_id: done, seq: i + 1, section: s.th, severity: i === 1 ? "major" : i === 2 ? "critical" : i === 3 ? "minor" : "ok", title: i === 2 ? "รอยร้าวโครงสร้างผนังครัว" : `ผลตรวจหัวข้อ ${i + 1}`, detail: i === 2 ? "พบรอยร้าวยาวกว่า 40 ซม." : null, cost_min: i >= 1 && i <= 3 ? 1000 * i : null, cost_max: i >= 1 && i <= 3 ? 2500 * i : null }));
    await sb.from("service_findings").insert(fs);
    await sb.from("service_reports").insert({ order_id: done, summary: "โดยรวมสภาพดี มีรอยร้าวที่ผนังครัวควรแก้ก่อนโอน", score: 76, repair_min: 6000, repair_max: 15000, created_by: pu.id });
    const closed = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "closed", code, title: "QA ปิดงานแล้ว", over: { ...visit, progress: 100, accepted_at: new Date().toISOString(), accepted_name: "QA", closed_at: new Date().toISOString() } });
    await sb.from("service_payouts").insert({ order_id: closed, provider_id: pv, gross_thb: 3500, fee_thb: 700, net_thb: 2800 });
    await sb.from("service_milestones").insert({ order_id: closed, seq: 1, kind: "deposit", label: "deposit", pct: 100, amount_thb: 3500, status: "paid" });

    const cp = await sess(browser, cust, mobile), pp = await sess(browser, pu, mobile), ap = await sess(browser, admin, mobile);
    const look = async (p: Page, path: string, sel: string[]) => {
      expect((await p.goto(path))?.status(), path).toBe(200);
      for (const s of sel) await expect(p.getByTestId(s), `${path} ${s}`).toBeVisible();
      expect.soft(await noHorizontalScroll(p), `${path} h-scroll`).toBe(true);
      expect.soft(await serious(p), `${path} a11y`).toEqual([]);
    };
    await look(cp, `/my-services/${accepted}`, ["svc-order", "svc-visit-book-section"]);
    await look(cp, `/my-services/${working}`, ["svc-order", "svc-chart"]);
    await expect(cp.getByTestId("svc-report-section")).toHaveCount(0);                           // ฉบับร่างยังไม่เห็น
    await look(pp, `/provider/${working}`, ["svc-findings-section", "svc-finding-form", "svc-deliver"]);
    await look(cp, `/my-services/${done}`, ["svc-report-section", "rep-dashboard", "rep-score", "rep-donut", "rep-sections", "rep-important", "svc-receive-section"]);
    await look(pp, `/provider/${done}`, ["rep-dashboard", "svc-visit-waiting"]);
    await look(cp, `/my-services/${closed}`, ["svc-order"]);
    await look(pp, "/provider", ["provider-home", "provider-payouts"]);
    await look(ap, "/admin/services/payouts", ["po-pending"]);
    await look(ap, "/admin/services/reports", ["rp-kpis", "rp-funnel", "rp-by-type", "rp-by-provider"]);
    await look(ap, "/admin/services/catalog", ["adm-catalog"]);
    await look(cp, "/services", ["services-page"]);
  } finally {
    const { purgeServices } = await import("./helpers");
    for (const u of [cust, pu, admin]) await purgeServices(u.id);
    for (const u of [cust, pu, admin]) await u.cleanup();
  }
});
