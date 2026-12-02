import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import http from "node:http";
import { createHmac } from "node:crypto";
import { adminClient, createTempUser, deleteListings, isLocal, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(300_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const BASE = () => process.env.E2E_BASE_URL ?? "http://localhost:3100";
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

// ───────────────────────── Live sync ─────────────────────────
test("live sync: a new notification and a chat message appear without reloading; ping needs no data; channels are private", async ({ page, browser }, info) => {
  test.skip(desktopOnly(info));
  const a = await createTempUser({ admin: false, roles: ["customer"] });
  const b = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    await signIn(page, a.email, a.password);
    await page.goto("/notifications");
    await expect(page.getByTestId("nt-empty")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-live", /socket|poll/);
    await page.waitForTimeout(2500); // ให้ baseline/การเชื่อมต่อเสร็จก่อนมีเหตุการณ์
    await sb.from("notifications").insert({ user_id: a.id, kind: "offer_received", href: "/offers" });
    await expect(page.getByTestId("nt-list")).toContainText("มีข้อเสนอราคาใหม่", { timeout: 30_000 }); // ไม่ได้ reload เอง

    // แชต: อีกฝ่ายส่ง → ขึ้นทันทีโดยไม่กดรีเฟรช
    const l = await seedListing({ ownerId: b.id, title: "QA live sync" });
    ids.push(l.id);
    const conv = (await sb.from("conversations").insert({ listing_id: l.id, buyer_id: a.id, owner_id: b.id }).select("id")).data![0].id as string;
    await sb.from("messages").insert({ conversation_id: conv, sender_id: b.id, body: "สวัสดีครับ" });
    await page.goto(`/messages/${conv}`);
    await expect(page.getByTestId("msg")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("data-live", /socket|poll/);
    await page.waitForTimeout(2500);
    await sb.from("messages").insert({ conversation_id: conv, sender_id: b.id, body: "ข้อความที่สอง" });
    await expect(page.getByTestId("msg")).toHaveCount(2, { timeout: 30_000 });
    // กำลังพิมพ์ → ไม่ refresh ทับสิ่งที่พิมพ์
    await page.getByTestId("chat-input").fill("กำลังพิมพ์อยู่");
    await sb.from("messages").insert({ conversation_id: conv, sender_id: b.id, body: "ข้อความที่สาม" });
    await page.waitForTimeout(6000);
    await expect(page.getByTestId("chat-input")).toHaveValue("กำลังพิมพ์อยู่");
    await expect(page.getByTestId("msg")).toHaveCount(2);

    // ping ไม่มีข้อมูล และเรียก live_ping ตรง ๆ ไม่ได้
    const uc = await userClient(a.email, a.password);
    expect((await uc.rpc("live_ping", { p_topic: `u:${b.id}` })).error).toBeTruthy();
    // นโยบายฟัง topic ตัดสินที่ฐานข้อมูล: ของตัวเอง + admin (เฉพาะทีมงาน)
    const tok = await page.request.get("/api/live/token");
    expect(tok.status()).toBe(200);
    const anon = await (await browser.newContext()).request.get(`${BASE()}/api/live/token`);
    expect(anon.status()).toBe(401);
    expect((await (await browser.newContext()).request.get(`${BASE()}/api/live`)).status()).toBe(401);
    const fp = await (await page.request.get("/api/live")).json();
    expect(fp.t).toMatch(/^n\d+@.*\|m\d+$/); // ตัวเลข+เวลาเท่านั้น ไม่มีข้อความ
    expect(JSON.stringify(fp)).not.toContain("ข้อความ");
  } finally {
    await deleteListings(ids);
    await a.cleanup();
    await b.cleanup();
  }
});

// ───────────────────────── LINE: ผูกบัญชี · webhook · คิว · โควตา ─────────────────────────
type LineCall = { path: string; headers: http.IncomingHttpHeaders; body: string };
test("LINE: admin setup, linking by one-time code, signed webhook, queue delivery with retry key, halting and prefs", async ({ page, browser }, info) => {
  test.skip(desktopOnly(info) || !isLocal(), "ต้องชี้ LINE_API_BASE ไปตัวจำลองในเครื่อง");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const user = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  const calls: LineCall[] = [];
  let pushStatus = 200;
  const fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { calls.push({ path: req.url ?? "", headers: req.headers, body }); res.statusCode = req.url?.includes("/push") ? pushStatus : 200; res.setHeader("Content-Type", "application/json"); res.end("{}"); });
  });
  await new Promise<void>((r) => fake.listen(4466, "127.0.0.1", r));
  const SECRET = "test-channel-secret-" + Date.now();
  const webhook = async (events: unknown[], sign = true, secret = SECRET) => {
    const raw = JSON.stringify({ events });
    const sig = createHmac("sha256", secret).update(raw).digest("base64");
    return page.request.post("/api/line/webhook", { data: raw, headers: { "Content-Type": "application/json", ...(sign ? { "X-Line-Signature": sig } : {}) } });
  };
  try {
    // ยังไม่ตั้งค่า → ผู้ใช้เห็นว่ายังไม่เปิด, webhook = 503
    await signIn(page, user.email, user.password);
    await page.goto("/account/line");
    await expect(page.getByTestId("line-unavailable")).toBeVisible();
    expect((await webhook([])).status()).toBe(503);

    // แอดมินตั้งค่า (secret/token เก็บแบบเข้ารหัส ไม่แสดงกลับ)
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/line");
    await expect(page.getByTestId("line-webhook-url")).toContainText("/api/line/webhook");
    await page.getByTestId("line-enabled").check();
    await page.getByTestId("line-basic").fill("@nspacetest");
    await page.getByTestId("line-secret").fill(SECRET);
    await page.getByTestId("line-token").fill("test-access-token-123");
    await page.getByTestId("line-save").click();
    await expect(page.getByTestId("line-ok")).toBeVisible();
    await expect(page.getByTestId("line-secret-state")).toContainText("ตั้งค่าแล้ว");
    expect(await page.content()).not.toContain(SECRET);
    const row = (await sb.from("line_settings").select("*").eq("id", 1).single()).data!;
    expect(row.channel_secret_enc).not.toContain(SECRET);
    expect(row.access_token_enc).not.toContain("test-access-token");
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);

    // ผู้ใช้ขอรหัส → เห็นรหัสครั้งเดียว; ฐานข้อมูลเก็บแค่ hash
    await page.context().clearCookies();
    await signIn(page, user.email, user.password);
    await page.goto("/account/line");
    // หน้าออกรหัสให้ทันที (ไม่ต้องกดเริ่ม) และเป็นขั้นตอน 4 ข้อ
    await expect(page.getByTestId("line-code")).toHaveText(/^[A-Z2-9]{8}$/);
    const code0 = (await page.getByTestId("line-code").innerText()).trim();
    for (const n of [1, 2, 3, 4]) await expect(page.getByTestId(`line-step-${n}`)).toBeVisible();
    await expect(page.getByTestId("line-expires")).toContainText("หมดอายุ");
    await expect(page.getByTestId("line-add-friend")).toHaveAttribute("href", /line\.me\/R\/ti\/p\/%40/);
    await expect(page.getByTestId("line-send-code")).toHaveAttribute("href", new RegExp(`line\\.me/R/oaMessage/%40[^/]+/\\?${code0}$`));
    await expect(page.getByTestId("line-waiting")).toBeVisible();
    await expect(page.getByTestId("line-noreply")).toBeVisible();
    // รีโหลดแล้วใช้รหัสเดิมที่ยังไม่หมดอายุ (ไม่ออกใหม่ทุกครั้ง); กด "ขอรหัสใหม่" ได้รหัสใหม่
    await page.reload();
    await expect(page.getByTestId("line-code")).toHaveText(code0);
    await page.getByTestId("line-copy").click();
    await expect(page.getByTestId("line-copy")).toContainText("คัดลอกแล้ว").catch(() => undefined); // headless อาจไม่อนุญาต clipboard
    await page.getByTestId("line-start").click();
    await expect(page.getByTestId("line-code")).not.toHaveText(code0, { timeout: 15_000 });
    await expect(page.getByTestId("line-code")).toHaveText(/^[A-Z2-9]{8}$/);
    const code2 = (await page.getByTestId("line-code").innerText()).trim();
    expect(code2).not.toBe(code0);
    await page.getByTestId("line-start").click();
    await expect(page.getByTestId("line-code")).not.toHaveText(code2, { timeout: 15_000 });
    await expect(page.getByTestId("line-code")).toHaveText(/^[A-Z2-9]{8}$/);
    const code = (await page.getByTestId("line-code").innerText()).trim(); // รหัสล่าสุดเท่านั้นที่ใช้ได้
    const lk = (await sb.from("line_links").select("code_hash, status, line_user_id").eq("user_id", user.id).single()).data!;
    expect(lk.status).toBe("pending");
    expect(lk.code_hash).toBeTruthy();
    expect(lk.code_hash).not.toContain(code);
    // client อ่านตารางลิงก์/คิว/ตั้งค่าตรงไม่ได้
    const uc = await userClient(user.email, user.password);
    for (const t of ["line_links", "line_settings", "notification_queue", "notification_settings", "automation_rules", "cron_ticks", "line_log"]) expect((await uc.from(t).select("*")).data ?? [], t).toEqual([]);

    // webhook: ไม่มี/ผิดลายเซ็น = 401; ลายเซ็นถูกแต่รหัสผิด = ตอบ 200 + ข้อความช่วยเหลือ; รหัสถูก = ผูก
    expect((await webhook([], false)).status()).toBe(401);
    expect((await webhook([], true, "wrong-secret")).status()).toBe(401);
    const LU = "Utest" + Date.now();
    const msg = (text: string, uid = LU) => ({ type: "message", replyToken: "rt-" + Math.random(), source: { userId: uid }, message: { type: "text", text } });
    expect((await webhook([msg("ABCD2345")])).status()).toBe(200);
    expect(calls.some((c) => c.path.includes("/reply") && c.body.includes("ไม่ถูกต้อง"))).toBe(true);
    expect((await sb.from("line_links").select("status").eq("user_id", user.id).single()).data?.status).toBe("pending");
    expect((await webhook([msg("link " + code.toLowerCase())])).status()).toBe(200);
    await expect.poll(async () => (await sb.from("line_links").select("status, line_user_id, code_hash").eq("user_id", user.id).single()).data).toMatchObject({ status: "active", line_user_id: LU, code_hash: null });
    expect(calls.some((c) => c.path.includes("/reply") && c.body.includes("เชื่อมต่อ LINE เรียบร้อย"))).toBe(true);
    expect(calls.every((c) => c.headers.authorization === "Bearer test-access-token-123")).toBe(true);
    // รหัสเดิมใช้ซ้ำไม่ได้ + บัญชี LINE อื่นยึดไม่ได้
    expect((await webhook([msg(code, "Uother" + Date.now())])).status()).toBe(200);
    expect((await sb.from("line_links").select("line_user_id").eq("user_id", user.id).single()).data?.line_user_id).toBe(LU);
    await page.reload();
    await expect(page.getByTestId("line-status")).toContainText("เชื่อมต่อแล้ว");

    // เหตุการณ์จริง: ผู้ซื้อแชตถึงเจ้าของ (ข้อความบริการ) → เข้าคิว LINE
    const l = await seedListing({ ownerId: user.id, title: "QA line notify" });
    ids.push(l.id);
    const bp = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "th-TH" })).newPage();
    const chat = async (text: string) => {
      await bp.goto(`/p/${l.slug}`);
      await bp.getByTestId("ct-message").fill(text);
      await bp.getByTestId("ct-send").click();
      await expect(bp.getByTestId("ct-ok")).toBeVisible();
    };
    await signIn(bp, buyer.email, buyer.password);
    await chat("สนใจทรัพย์นี้ค่ะ");
    const queued = async (kind?: string) => (await sb.from("notification_queue").select("id, status, kind").eq("user_id", user.id).match(kind ? { kind } : {})).data ?? [];
    await expect.poll(async () => (await queued("chat_message")).length).toBe(1);
    expect((await sb.from("notifications").select("kind").eq("user_id", user.id).eq("kind", "chat_message")).data?.length).toBe(1);
    // เตือน/แนะนำ: ปิดเป็นค่าเริ่มต้น → มีในแอปแต่ไม่เข้าคิว LINE
    const soon = () => new Date(Date.now() + 10 * 3600_000).toISOString();
    const v1 = (await sb.from("viewings").insert({ listing_id: l.id, requester_id: buyer.id, owner_id: user.id, kind: "onsite", starts_at: soon(), status: "confirmed" }).select("id")).data![0].id as string;

    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/rules");
    calls.length = 0;
    await page.getByTestId("tick-now").click();
    await expect.poll(async () => (await sb.from("notification_queue").select("status").eq("user_id", user.id).eq("status", "sent")).data?.length, { timeout: 120_000 }).toBeGreaterThan(0);   // tick รันทุกกฎ: ผ่านพร็อกซีช้าได้เกิน 30 วินาที
    await expect.poll(() => calls.some((c) => c.path.includes("/push") && String(c.body).includes(LU)), { timeout: 60_000 }).toBe(true);
    const push = calls.find((c) => c.path.includes("/push") && String(c.body).includes(LU))!;   // คิวทั้งระบบถูกส่งในรอบเดียวกัน (มีข้อมูลเดโม) — เลือกเฉพาะของผู้ใช้ทดสอบ
    const sent = (await sb.from("notification_queue").select("id").eq("user_id", user.id).eq("status", "sent")).data!.map((r) => r.id);
    expect(sent).toContain(push.headers["x-line-retry-key"]);
    const pj = JSON.parse(push.body);
    expect(pj.to).toBe(LU);
    expect(pj.messages[0].type).toBe("flex");
    expect(pj.messages[0].altText.length).toBeGreaterThan(5);
    expect(push.body).toContain("openExternalBrowser=1");
    await page.goto("/admin/rules");
    await expect(page.getByTestId("ticks")).toContainText("LINE: ส่ง");
    expect((await sb.from("notifications").select("kind").eq("user_id", user.id).eq("kind", "viewing_reminder")).data?.length).toBe(1); // ในแอปมี
    expect((await queued("viewing_reminder")).length).toBe(0); // LINE ไม่มี (opt-in)

    // token ถูกปฏิเสธ (401) → หยุดทั้งระบบ 6 ชม. + แจ้งแอดมิน; "ส่งต่อ" ล้างสถานะ
    await sb.from("notification_queue").insert({ user_id: user.id, kind: "offer_received", title: "หยุด?", body: "x", category: "transactional" });
    pushStatus = 401;
    await page.getByTestId("tick-now").click();
    await expect.poll(async () => (await sb.from("notification_settings").select("halted_until").eq("id", 1).single()).data?.halted_until, { timeout: 30_000 }).toBeTruthy();
    await page.goto("/admin/line");
    await expect(page.getByTestId("line-halted")).toBeVisible();
    pushStatus = 200;
    await page.getByTestId("line-resume").check();
    await page.getByTestId("line-limits-save").click();
    await expect(page.getByTestId("line-ok")).toBeVisible();
    expect((await sb.from("notification_settings").select("halted_until").eq("id", 1).single()).data?.halted_until).toBeNull();
    // ค่าเพดานผิดถูกปฏิเสธ (สำรอง > เพดาน)
    await page.getByTestId("line-cap").fill("10");
    await page.getByTestId("line-reserve").fill("50");
    await page.getByTestId("line-limits-save").click();
    await expect(page.getByTestId("line-err")).toBeVisible();

    // ผู้ใช้เปิดรับ "เตือน/แนะนำ" เองได้; ปิดข้อความบริการ
    await page.context().clearCookies();
    await signIn(page, user.email, user.password);
    await page.goto("/account/line");
    await page.getByTestId("pref-rem").check();
    await page.getByTestId("pref-tx").uncheck();
    await expect.poll(async () => (await sb.from("notification_prefs").select("line_reminders, line_transactional").eq("user_id", user.id).single()).data).toMatchObject({ line_reminders: true, line_transactional: false });
    await sb.from("viewings").update({ status: "cancelled" }).eq("id", v1);
    await sb.from("viewings").insert({ listing_id: l.id, requester_id: buyer.id, owner_id: user.id, kind: "video", starts_at: soon(), status: "confirmed", video_url: "https://meet.example.com/x" });
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/rules");
    await page.getByTestId("tick-now").click();
    await expect.poll(async () => (await queued("viewing_reminder")).length, { timeout: 30_000 }).toBe(1); // เปิดรับเตือนแล้ว → เข้าคิว
    const before = (await queued()).length;
    await chat("ข้อความถัดไป");
    await page.waitForTimeout(1500);
    expect((await queued()).length).toBe(before); // ข้อความบริการถูกปิด → ไม่เข้าคิว
    await bp.context().close();

    // unfollow → หยุดส่ง; ยกเลิกการเชื่อมต่อได้
    expect((await webhook([{ type: "unfollow", source: { userId: LU } }])).status()).toBe(200);
    await expect.poll(async () => (await sb.from("line_links").select("status").eq("user_id", user.id).single()).data?.status).toBe("stopped");
    await page.context().clearCookies();
    await signIn(page, user.email, user.password);
    await page.goto("/account/line");
    await expect(page.getByTestId("line-status")).toContainText("หยุดส่ง");
    expect(await serious(page)).toEqual([]);
  } finally {
    fake.close();
    await deleteListings(ids);
    await buyer.cleanup();
    await sb.from("line_settings").update({ enabled: false, basic_id: null, channel_secret_enc: null, access_token_enc: null }).eq("id", 1);
    await sb.from("notification_settings").update({ halted_until: null, halted_reason: null, line_monthly_cap: 200, line_reserve: 20 }).eq("id", 1);
    await admin.cleanup();
    await user.cleanup();
  }
});

// ───────────────────────── กฎอัตโนมัติ ─────────────────────────
test("automation: rules are validated, ticks are idempotent and each rule does its job; cron endpoint is protected", async ({ page, request }, info) => {
  test.skip(desktopOnly(info));
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const plain = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  const day = 86_400_000;
  try {
    // ปลายทาง cron: ไม่มี/ผิด secret = 401 (ไม่ใช่ปุ่มสาธารณะ)
    expect((await request.post(`${BASE()}/api/cron/tick`)).status()).toBe(401);
    expect((await request.post(`${BASE()}/api/cron/tick`, { headers: { Authorization: "Bearer nope" } })).status()).toBe(401);
    expect((await request.get(`${BASE()}/api/cron/tick`, { headers: { Authorization: "Bearer " } })).status()).toBe(401);

    // หน้ากฎ: คนทั่วไป 404; แอดมินแก้ได้เฉพาะพารามิเตอร์ที่มี และต้องเป็นตัวเลข
    await signIn(page, plain.email, plain.password);
    expect((await page.goto("/admin/rules"))?.status()).toBe(404);
    expect((await page.goto("/admin/line"))?.status()).toBe(404);
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/rules");
    await expect(page.getByTestId("rule")).toHaveCount(12);
    const lead = page.locator('[data-testid="rule"][data-key="lead_stale"]');
    await lead.getByTestId("rule-param-days").fill("abc");
    await lead.getByTestId("rule-save").click();
    await expect(lead.getByTestId("rule-err")).toBeVisible();
    await lead.getByTestId("rule-param-days").fill("2");
    await lead.getByTestId("rule-save").click();
    await expect(lead.getByTestId("rule-ok")).toBeVisible();
    expect((await sb.from("automation_rules").select("params").eq("key", "lead_stale").single()).data?.params).toEqual({ days: 2 });
    expect((await sb.from("audit_log").select("action").eq("actor_id", admin.id).like("action", "%rule%")).data?.length).toBeGreaterThan(0);
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);

    // ข้อมูลทดสอบ
    const old = await seedListing({ ownerId: owner.id, title: "QA เก่ามาก", extra: { last_confirmed_at: new Date(Date.now() - 200 * day).toISOString(), published_at: new Date(Date.now() - 200 * day).toISOString() } });
    const aging = await seedListing({ ownerId: owner.id, title: "QA เริ่มเก่า", extra: { last_confirmed_at: new Date(Date.now() - 90 * day).toISOString() } });
    const fresh = await seedListing({ ownerId: owner.id, title: "QA สด" });
    const dropped = await seedListing({ ownerId: owner.id, title: "QA ราคาลด", offers: [{ type: "sale", price: 5_000_000 }] });
    ids.push(old.id, aging.id, fresh.id, dropped.id);
    await sb.from("favorites").insert({ user_id: buyer.id, listing_id: dropped.id });
    await sb.from("listing_offers").update({ price_thb: 4_500_000 }).eq("listing_id", dropped.id).eq("offer_type", "sale"); // trigger บันทึกประวัติราคา → ลด 10%
    const soonV = (await sb.from("viewings").insert({ listing_id: fresh.id, requester_id: buyer.id, owner_id: owner.id, kind: "onsite", starts_at: new Date(Date.now() + 6 * 3600_000).toISOString(), status: "confirmed" }).select("id")).data![0].id as string;
    const farV = (await sb.from("viewings").insert({ listing_id: aging.id, requester_id: buyer.id, owner_id: owner.id, kind: "onsite", starts_at: new Date(Date.now() + 5 * day).toISOString(), status: "confirmed" }).select("id")).data![0].id as string;
    const staleLead = (await sb.from("leads").insert({ listing_id: fresh.id, owner_id: owner.id, buyer_id: buyer.id, source: "chat", stage: "contacted", updated_at: new Date(Date.now() - 4 * day).toISOString() }).select("id")).data![0].id as string; // trigger touch ทำงานตอน UPDATE เท่านั้น
    await sb.from("notification_queue").insert({ user_id: owner.id, kind: "chat_message", title: "เก่า", body: "x", category: "transactional", created_at: new Date(Date.now() - 48 * 3600_000).toISOString() });
    const secret = process.env.CRON_SECRET;
    const tick = async () => {
      if (secret) { const r = await request.post(`${BASE()}/api/cron/tick`, { headers: { Authorization: `Bearer ${secret}` } }); expect(r.status()).toBe(200); return (await r.json()).summary as { rules: Record<string, number> }; }
      await page.goto("/admin/rules");
      await page.getByTestId("tick-now").click();
      await expect.poll(async () => (await sb.from("cron_ticks").select("id", { count: "exact", head: true })).count).toBeGreaterThan(0);
      return (await sb.from("cron_ticks").select("summary").order("started_at", { ascending: false }).limit(1).single()).data!.summary as { rules: Record<string, number> };
    };
    const first = await tick();
    const kinds = async (uid: string) => ((await sb.from("notifications").select("kind").eq("user_id", uid)).data ?? []).map((r) => r.kind);
    const ok = await kinds(owner.id);
    expect(ok).toContain("listing_freshness"); // aging (90 วัน ≥ 75)
    expect(ok).toContain("listing_expired"); // old (200 วัน ≥ 120)
    expect(ok.filter((k) => k === "viewing_reminder")).toHaveLength(1); // เฉพาะนัดที่อยู่ใน 24 ชม.
    expect(ok).toContain("lead_stale");
    const bk = await kinds(buyer.id);
    expect(bk).toContain("viewing_reminder");
    expect(bk).toContain("price_drop");
    expect(bk.filter((k) => k === "viewing_reminder")).toHaveLength(1);
    expect((await sb.from("listings").select("status").eq("id", old.id).single()).data?.status).toBe("expired");
    expect((await sb.from("listings").select("status").eq("id", fresh.id).single()).data?.status).toBe("published");
    expect((await sb.from("notification_queue").select("status").eq("user_id", owner.id).eq("kind", "chat_message").eq("body", "x").single()).data?.status).toBe("expired");
    expect(first.rules.price_drop).toBeGreaterThanOrEqual(1);
    void soonV; void farV;

    // รันซ้ำ = ไม่บอกซ้ำ (dedupe key)
    const countBefore = (await kinds(owner.id)).length + (await kinds(buyer.id)).length;
    await tick();
    expect((await kinds(owner.id)).length + (await kinds(buyer.id)).length).toBe(countBefore);

    // ปิดกฎ → -1 และไม่ทำงาน
    await sb.from("automation_rules").update({ enabled: false }).eq("key", "lead_stale");
    const off = await tick();
    expect(off.rules.lead_stale).toBe(-1);
    await page.goto("/admin/rules");
    await expect(page.getByTestId("ticks")).toContainText("ปิดอยู่");
  } finally {
    await sb.from("automation_rules").update({ enabled: true, params: { days: 3 } }).eq("key", "lead_stale");
    await deleteListings(ids);
    await admin.cleanup(); await owner.cleanup(); await buyer.cleanup(); await plain.cleanup();
  }
});

// ───────────────────────── Reverse Matching ─────────────────────────
test("reverse matching: opt-in buyer receives an owner's suggestion; owner sees only a count; block, limits and privacy hold", async ({ page, browser }, info) => {
  test.skip(desktopOnly(info));
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const other = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA ย้อนกลับ", province: "nonthaburi", type: "house", beds: 3, offers: [{ type: "sale", price: 3_500_000 }] });
    ids.push(l.id);
    // ผู้ซื้อเปิดรับ + ต้องยินยอม
    await signIn(page, buyer.email, buyer.password);
    await page.goto("/match");
    await page.getByTestId("wish-enabled").check();
    await page.getByTestId("wish-max").fill("4000000");
    await page.getByTestId("wish-beds").fill("2");
    await page.getByTestId("wish-provinces").selectOption("nonthaburi");
    await page.getByTestId("wish-type-house").check({ force: true });
    await page.getByTestId("wish-consent").uncheck();
    await page.getByTestId("wish-save").click();
    await expect(page.getByTestId("wish-err")).toBeVisible(); // ไม่ยินยอม = เปิดไม่ได้
    await page.getByTestId("wish-consent").check();
    await page.getByTestId("wish-save").click();
    await expect(page.getByTestId("wish-ok")).toBeVisible();
    expect((await sb.from("buyer_wishes").select("enabled, max_price_thb, provinces").eq("user_id", buyer.id).single()).data).toMatchObject({ enabled: true, provinces: ["nonthaburi"] });
    // อีกคนเปิดรับแต่ไม่ตรงเงื่อนไข (งบต่ำ)
    await sb.from("buyer_wishes").insert({ user_id: other.id, enabled: true, mode: "buy", provinces: ["nonthaburi"], max_price_thb: 1_000_000 });
    const uo = await userClient(other.email, other.password);
    expect((await uo.from("buyer_wishes").select("*")).data?.map((r) => r.user_id)).toEqual([other.id]); // เห็นเฉพาะของตัวเอง

    // เจ้าของ: เห็นเฉพาะ "จำนวน" → ส่ง
    const op = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await signIn(op, owner.email, owner.password);
    await op.goto("/owner/reverse");
    await op.getByTestId("rm-count").click();
    await expect(op.getByTestId("rm-count-out")).toContainText("1");
    expect(await serious(op)).toEqual([]);
    await op.getByTestId("rm-send").click();
    await expect(op.getByTestId("rm-ok")).toContainText("1");
    const oc = await userClient(owner.email, owner.password);
    expect((await oc.from("reverse_offers").select("*")).data ?? []).toEqual([]); // เจ้าของอ่านแถวไม่ได้ → ไม่รู้ว่าผู้ซื้อคือใคร
    expect((await oc.from("buyer_wishes").select("*")).data ?? []).toEqual([]);
    // ส่งซ้ำ = ไม่ส่งซ้ำ
    await op.reload();
    await op.getByTestId("rm-count").click();
    await expect(op.getByTestId("rm-count-out")).toContainText("0");

    // ผู้ซื้อเห็นข้อเสนอ + แจ้งเตือน
    await page.goto("/match");
    await expect(page.getByTestId("rm-inbox-item")).toHaveCount(1);
    await expect(page.getByTestId("rm-inbox")).toContainText("QA ย้อนกลับ");
    await page.goto("/notifications");
    await expect(page.getByTestId("nt-list")).toContainText("ผู้ขายเสนอทรัพย์");
    expect(await noHorizontalScroll(page)).toBe(true);

    // บล็อกเจ้าของ → ทรัพย์ถัดไปของเจ้าของนี้ไม่ถึงผู้ซื้อ
    await page.goto("/match");
    await page.getByTestId("rm-block").click();
    await expect(page.getByTestId("rm-inbox-empty")).toBeVisible();
    const l2 = await seedListing({ ownerId: owner.id, title: "QA ย้อนกลับ 2", province: "nonthaburi", type: "house", beds: 3, offers: [{ type: "sale", price: 3_000_000 }] });
    ids.push(l2.id);
    await op.goto("/owner/reverse");
    await op.getByTestId("rm-row").filter({ hasText: "QA ย้อนกลับ 2" }).getByTestId("rm-count").click();
    await expect(op.getByTestId("rm-row").filter({ hasText: "QA ย้อนกลับ 2" }).getByTestId("rm-count-out")).toContainText("0");

    // ไม่ใช่เจ้าของประกาศ = ใช้ไม่ได้ (ตรวจที่ server) และลบความต้องการได้ (PDPA)
    await page.goto("/match");
    await page.getByTestId("wish-delete").click();
    await expect.poll(async () => (await sb.from("buyer_wishes").select("user_id").eq("user_id", buyer.id)).data?.length).toBe(0);
    await op.context().close();
  } finally {
    await deleteListings(ids);
    await buyer.cleanup(); await other.cleanup(); await owner.cleanup();
  }
});
