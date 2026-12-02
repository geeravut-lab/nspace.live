import { expect as baseExpect, test, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, seedProvider, seedServiceOrder, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 45_000 });
test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const DAY = 86_400_000;
const bkk = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const sess = async (browser: Browser, u: { email: string; password: string }, mobile = false) => {
  const c = await browser.newContext(mobile ? { locale: "th-TH", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { locale: "th-TH", viewport: { width: 1280, height: 900 } });
  const p = await c.newPage(); await signIn(p, u.email, u.password); return p;
};
const serious = async (p: import("@playwright/test").Page) => (await new AxeBuilder({ page: p }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

test("follow-ups: reminders, escalation to the coordinator, missing daily reports, closing after warranty (cron) + coordinator decisions", async ({ browser, request }, info) => {
  test.skip(desktopOnly(info));
  const secret = process.env.CRON_SECRET;
  test.skip(!secret, "CRON_SECRET is not configured here");
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const pv = await seedProvider(pu.id);
    const mk = (status: string, over: Record<string, unknown>, title: string) => seedServiceOrder({ customerId: cust.id, providerId: pv, status, title, over });
    const remind = await mk("ready_for_inspection", { ready_at: new Date(Date.now() - 3.5 * DAY).toISOString(), progress: 100 }, "QA เตือนครั้งที่ 1");
    const escal = await mk("ready_for_inspection", { ready_at: new Date(Date.now() - 8 * DAY).toISOString(), progress: 100, warranty_days: 90 }, "QA ลูกค้าเงียบเกิน 7 วัน");
    const escal2 = await mk("ready_for_inspection", { ready_at: new Date(Date.now() - 9 * DAY).toISOString(), progress: 100 }, "QA เงียบ รอรอบใหม่");
    const missing = await mk("in_progress", { start_date: bkk(Date.now() - 3 * DAY), started_at: new Date(Date.now() - 3 * DAY).toISOString(), progress: 20, end_date: bkk(Date.now() + 5 * DAY) }, "QA ขาดรายงานรายวัน");
    const expired = await mk("warranty", { warranty_until: bkk(Date.now() - DAY), progress: 100 }, "QA หมดประกัน");
    const claimed = await mk("warranty", { warranty_until: bkk(Date.now() - DAY), progress: 100 }, "QA หมดประกันแต่มีเคลมค้าง");
    await sb.from("service_warranty_claims").insert({ order_id: claimed, opened_by: cust.id, title: "QA เคลมค้าง" });
    await sb.from("service_phases").insert({ order_id: missing, seq: 1, title: "งานหลัก", weight: 100, planned_start: bkk(Date.now() - 3 * DAY), planned_end: bkk(Date.now() + 5 * DAY), status: "doing" });

    const r = await request.post("/api/cron/tick", { headers: { authorization: `Bearer ${secret}` } });
    expect(r.status()).toBe(200);
    const run2 = await request.post("/api/cron/tick", { headers: { authorization: `Bearer ${secret}` } });   // รันซ้ำ: dedupe ไม่แจ้งซ้ำ
    expect(run2.status()).toBe(200);

    const notes = async (uid: string, kind: string) => (await sb.from("notifications").select("id, href").eq("user_id", uid).eq("kind", kind)).data ?? [];
    expect((await notes(cust.id, "svc_silent_remind")).filter((n) => n.href?.includes(remind))).toHaveLength(1);       // เตือนครั้งเดียว (วันที่ 3)
    expect((await sb.from("service_orders").select("needs_coordinator").eq("id", remind).single()).data?.needs_coordinator).toBe(false);
    for (const id of [escal, escal2]) expect((await sb.from("service_orders").select("needs_coordinator").eq("id", id).single()).data?.needs_coordinator, id).toBe(true);
    expect((await notes(admin.id, "svc_silent_escalate")).filter((n) => n.href?.includes(escal))).toHaveLength(1);
    expect((await notes(admin.id, "svc_log_missing_staff")).filter((n) => n.href?.includes(missing)).length).toBe(1);   // ขาดรายงานของวันก่อนหน้า → แจ้งผู้ประสานงาน
    expect((await sb.from("service_orders").select("status").eq("id", expired).single()).data?.status).toBe("closed");  // หมดประกัน ไม่มีเคลมค้าง → ปิด
    expect((await sb.from("service_orders").select("status").eq("id", claimed).single()).data?.status).toBe("warranty");

    // ลูกค้าเห็นป้ายบอกตรงๆ ว่ายังไม่มีรายงาน
    const cp = await sess(browser, cust);
    await cp.goto(`/my-services/${missing}`);
    await expect(cp.getByTestId("svc-missing-log")).toBeVisible();
    await expect(cp.getByTestId("svc-ring").first()).toContainText("20%");

    // ผู้ประสานงานตัดสิน: ยอมรับแทน (ต้องมีเหตุผล) / รออีกรอบ
    const ap = await sess(browser, admin);
    await ap.goto(`/admin/services/${escal}`);
    await expect(ap.getByTestId("svc-needs-coord")).toBeVisible();
    await expect(ap.getByTestId("svc-coord-accept")).toBeDisabled();                       // ยังไม่ใส่เหตุผล
    await ap.getByTestId("svc-coord-note").fill("ตรวจรูปและรายงานแล้ว งานตรงตามสัญญา ลูกค้าไม่ตอบหลังเตือน 2 ครั้ง");
    await ap.getByTestId("svc-coord-accept").click();
    await expect(ap.getByTestId("svc-order")).toHaveAttribute("data-status", "warranty");
    const o = (await sb.from("service_orders").select("accepted_name, warranty_until, needs_coordinator").eq("id", escal).single()).data!;
    expect(o.accepted_name).toBe("NSpace coordinator"); expect(o.needs_coordinator).toBe(false); expect(o.warranty_until).toBeTruthy();
    expect((await notes(cust.id, "svc_accepted_by_coordinator")).filter((n) => n.href?.includes(escal))).toHaveLength(1);
    await ap.goto(`/admin/services/${escal2}`);
    await ap.getByTestId("svc-coord-wait").click();
    await expect.poll(async () => (await sb.from("service_orders").select("needs_coordinator, ready_at").eq("id", escal2).single()).data?.needs_coordinator).toBe(false);
    expect(new Date((await sb.from("service_orders").select("ready_at").eq("id", escal2).single()).data!.ready_at as string).getTime()).toBeGreaterThan(Date.now() - 5 * 60_000);   // เริ่มนับรอบใหม่
    await ap.context().close(); await cp.context().close();
  } finally { for (const u of [pu, cust, admin]) await u.cleanup(); }
});

test("dispute: customer opens it, the job pauses, the coordinator resolves it back to work", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const pv = await seedProvider(pu.id);
    const oid = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "in_progress", title: "QA ข้อพิพาท", over: { start_date: bkk(), started_at: new Date().toISOString(), progress: 30, end_date: bkk(Date.now() + 5 * DAY) } });
    const cp = await sess(browser, cust);
    await cp.goto(`/my-services/${oid}`);
    await cp.getByTestId("svc-dispute-open").click();
    await expect(cp.getByTestId("svc-dispute-send")).toBeDisabled();
    await cp.getByTestId("svc-dispute-reason").fill("งานที่ทำไม่ตรงกับแบบที่ตกลงไว้ในใบเสนอราคา");
    await cp.getByTestId("svc-dispute-send").click();
    await expect(cp.getByTestId("svc-order")).toHaveAttribute("data-status", "disputed");
    expect((await sb.from("service_orders").select("disputed_from").eq("id", oid).single()).data?.disputed_from).toBe("in_progress");
    const pp = await sess(browser, pu);
    await pp.goto(`/provider/${oid}`);
    await expect(pp.getByTestId("svc-order")).toHaveAttribute("data-status", "disputed");
    await expect(pp.getByTestId("svc-log-form")).toHaveCount(0);                 // งานพักระหว่างไกล่เกลี่ย ลงรายงานไม่ได้
    expect((await sb.from("notifications").select("id").eq("user_id", pu.id).eq("kind", "svc_dispute")).data).toHaveLength(1);
    await expect.poll(async () => (await sb.from("notifications").select("id").eq("user_id", admin.id).eq("kind", "svc_dispute")).data?.length, { timeout: 30_000 }).toBe(1);

    const ap = await sess(browser, admin);
    await ap.goto(`/admin/services/${oid}`);
    await expect(ap.getByTestId("svc-dres-send")).toBeDisabled();
    await ap.getByTestId("svc-dres-text").fill("ตรวจรูปรายวันแล้ว ผู้ให้บริการปรับแก้ตามแบบภายใน 2 วัน");
    await ap.getByTestId("svc-dres-send").click();
    await expect(ap.getByTestId("svc-order")).toHaveAttribute("data-status", "in_progress");
    expect((await sb.from("service_disputes").select("status").eq("order_id", oid).single()).data?.status).toBe("resolved");
    const acts = (await sb.from("audit_log").select("action").eq("entity_id", oid)).data!.map((a) => a.action as string);
    expect(acts).toContain("service.dispute_open");
    await pp.context().close(); await ap.context().close(); await cp.context().close();
  } finally { for (const u of [pu, cust, admin]) await u.cleanup(); }
});

test("mobile + desktop: every state of a job renders without horizontal scroll or serious accessibility issues", async ({ browser }, info) => {
  const mobile = info.project.name === "mobile";
  const sb = adminClient();
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    const pv = await seedProvider(pu.id);
    const base = { start_date: bkk(), end_date: bkk(Date.now() + 5 * DAY), started_at: new Date().toISOString() };
    const quoted = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "quoted", title: "QA ใบเสนอราคา" });
    await sb.from("service_quotes").insert({ order_id: quoted, provider_id: pv, items: [{ desc: "ปูกระเบื้อง", qty: 10, unit: "ตร.ม.", unitPrice: 1500 }, { desc: "ทาสี", qty: 1, unit: "งาน", unitPrice: 25000 }], subtotal: 40000, duration_days: 3, proposed_start: bkk(), deposit_pct: 30, progress_pct: 40, handover_pct: 20, retention_pct: 10, phases: [{ title: "งานหลัก", weight: 60, days: 2 }, { title: "ส่งมอบ", weight: 40, days: 1 }] });
    const survey = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "survey", title: "QA สำรวจ" });
    const prog = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "in_progress", title: "QA กำลังทำงาน", over: { ...base, progress: 45 } });
    await sb.from("service_phases").insert([{ order_id: prog, seq: 1, title: "สำรวจ", weight: 30, planned_start: bkk(), planned_end: bkk(), status: "done" }, { order_id: prog, seq: 2, title: "งานหลัก", weight: 70, planned_start: bkk(Date.now() + DAY), planned_end: bkk(Date.now() + 4 * DAY), status: "doing" }]);
    await sb.from("service_logs").insert({ order_id: prog, log_date: bkk(), author_id: pu.id, summary: "รื้อและเตรียมพื้นที่เสร็จ", progress_pct: 45, tasks: [{ t: "รื้อกระเบื้อง", done: true }], delay_reason: "weather", delay_days: 1 });
    await sb.from("service_milestones").insert([{ order_id: prog, seq: 1, kind: "deposit", label: "deposit", pct: 30, amount_thb: 12000, status: "paid" }, { order_id: prog, seq: 2, kind: "progress", label: "progress", pct: 40, amount_thb: 16000, status: "due" }, { order_id: prog, seq: 4, kind: "retention", label: "retention", pct: 10, amount_thb: 4000, status: "planned" }]);
    await sb.from("service_changes").insert({ order_id: prog, proposed_by: pu.id, title: "เพิ่มชั้นวางของ", amount_thb: 5000, days_delta: 1 });
    const insp = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "ready_for_inspection", title: "QA ตรวจรับ", over: { ...base, progress: 100, ready_at: new Date().toISOString() } });
    const ir = (await sb.from("service_inspections").insert({ order_id: insp, round: 1 }).select("id")).data![0].id as string;
    await sb.from("service_inspection_items").insert(["ผนังและสี", "พื้น", "ไฟฟ้า"].map((title, i) => ({ inspection_id: ir, order_id: insp, seq: i + 1, title })));
    const rework = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "rework", title: "QA แก้งาน", over: { ...base, progress: 100 } });
    await sb.from("service_defects").insert({ order_id: rework, round: 1, title: "กันซึมมุมผนัง", detail: "น้ำซึม", due_on: bkk(Date.now() + 7 * DAY) });
    const warranty = await seedServiceOrder({ customerId: cust.id, providerId: pv, status: "warranty", title: "QA ประกัน", over: { ...base, progress: 100, warranty_until: bkk(Date.now() + 80 * DAY), accepted_at: new Date().toISOString(), accepted_name: "ลูกค้า" } });
    await sb.from("service_warranty_claims").insert({ order_id: warranty, opened_by: cust.id, title: "กระเบื้องหลุด" });

    const cp = await sess(browser, cust, mobile), pp = await sess(browser, pu, mobile), ap = await sess(browser, admin, mobile);
    const look = async (p: import("@playwright/test").Page, path: string, sel: string[]) => {
      expect((await p.goto(path))?.status(), path).toBe(200);
      for (const s of sel) await expect(p.getByTestId(s), `${path} ${s}`).toBeVisible();
      expect.soft(await noHorizontalScroll(p), `${path} h-scroll`).toBe(true);
      expect.soft(await serious(p), `${path} a11y`).toEqual([]);
    };
    await look(cp, "/services", ["services-page"]);
    await look(cp, "/services/renovation", ["service-detail", "svc-request-form"]);
    await look(cp, "/my-services", ["my-services", "svc-kpis"]);
    await look(cp, `/my-services/${quoted}`, ["svc-order", "svc-stepper", "svc-quote-table", "svc-quote-decision"]);
    await look(cp, `/my-services/${prog}`, ["svc-order", "svc-chart", "svc-milestones", "svc-log-feed", "svc-changes"]);
    await look(cp, `/my-services/${insp}`, ["svc-inspection"]);
    await look(cp, `/my-services/${rework}`, ["svc-defects"]);
    await look(cp, `/my-services/${warranty}`, ["svc-warranty", "svc-review"]);
    await look(pp, "/provider", ["provider-home"]);
    await look(pp, `/provider/${survey}`, ["svc-survey-form", "svc-quote-form"]);
    await look(pp, `/provider/${prog}`, ["svc-log-form", "svc-changes"]);
    await look(pp, `/provider/${rework}`, ["svc-defects"]);
    await look(ap, "/admin/services", ["adm-svc-kpis", "adm-svc-board", "adm-svc-list"]);
    await look(ap, "/admin/services/providers", ["adm-providers"]);
    await look(ap, "/admin/services/catalog", ["adm-catalog"]);
    await look(ap, `/admin/services/${prog}`, ["adm-svc-actions", "svc-order"]);
    // ลูกค้าเปิดหน้าผู้ให้บริการ/แอดมินของใบงานตัวเอง ไม่ได้
    expect((await cp.goto("/admin/services"))?.status()).toBe(404);
    await cp.goto(`/provider/${prog}`); await expect(cp).toHaveURL(new RegExp(`/my-services/${prog}$`));
    for (const p of [cp, pp, ap]) await p.context().close();
  } finally { for (const u of [pu, cust, admin]) await u.cleanup(); }
});
