import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { adminClient, anonClient, createTempUser, deleteListings, mine, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(300_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const serious = async (page: Page) => {
  const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
  return res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
};
const png = () => sharp({ create: { width: 64, height: 64, channels: 3, background: "#e8e0cf" } }).png().toBuffer();

// ───────────────────────── เครื่องคำนวณ ─────────────────────────
test("calculators: mortgage, transfer costs, yield and rent-vs-buy compute correctly", async ({ page }) => {
  await page.goto("/calculators");
  await expect(page.getByTestId("calculators")).toBeVisible();
  await page.getByTestId("calc-price").fill("3000000");
  await page.getByTestId("calc-down").fill("0");
  await page.getByTestId("calc-rate").fill("4.5");
  await page.getByTestId("calc-years").fill("30");
  await expect(page.getByTestId("out-monthly")).toContainText("15,201");
  await page.getByTestId("calc-tab-transfer").click();
  await page.getByTestId("calc-price").fill("5000000");
  await page.getByTestId("calc-held").fill("8");
  await expect(page.getByTestId("out-fee")).toContainText("100,000");
  await page.getByTestId("calc-held").fill("2");
  await expect(page.getByTestId("out-sbt")).toContainText("165,000"); // 3.3% ของ 5,000,000
  await page.getByTestId("calc-tab-yield").click();
  await page.getByTestId("calc-price").fill("3000000");
  await page.getByTestId("calc-rent").fill("15000");
  await expect(page.getByTestId("out-gross")).toContainText("6");
  await page.getByTestId("calc-tab-rvb").click();
  await expect(page.getByTestId("rvb-table")).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await serious(page)).toEqual([]);
  await page.goto("/calculators?price=7500000");
  await expect(page.getByTestId("calc-price")).toHaveValue("7500000");
});

test("admin edits the rates and the calculator follows; invalid rates are refused", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const plain = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await signIn(page, plain.email, plain.password);
    expect((await page.goto("/admin/rates"))?.status()).toBe(404);
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/rates");
    await page.getByTestId("rate-transfer_fee_pct").fill("99");
    await page.getByTestId("rates-save").click();
    await expect(page.getByTestId("rates-error")).toBeVisible();
    await page.getByTestId("rate-transfer_fee_pct").fill("1");
    await page.getByTestId("rates-save").click();
    await expect(page.getByTestId("rates-ok")).toBeVisible();
    await page.goto("/calculators");
    await page.getByTestId("calc-tab-transfer").click();
    await page.getByTestId("calc-price").fill("5000000");
    await page.getByTestId("calc-held").fill("8");
    await expect(page.getByTestId("out-fee")).toContainText("50,000");
  } finally {
    await sb.from("platform_settings").update({ rates: {} }).eq("id", 1);
    await admin.cleanup();
    await plain.cleanup();
  }
});

// ───────────────────────── ยืนยันตัวตน/โฉนด + ป้ายความน่าเชื่อถือ ─────────────────────────
test("verification: upload → staff reviews (logged) → badges; private docs stay private; self-review refused", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const staff = await createTempUser({ admin: true, roles: ["customer"] });
  const other = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA ยืนยันโฉนด", extra: { last_confirmed_at: null } });
    ids.push(l.id);
    await page.goto(`/p/${l.slug}`);
    await expect(page.getByTestId("badge-none")).toBeVisible();
    await expect(page.getByTestId("official-warning")).toContainText("02-141-5555");

    await signIn(page, owner.email, owner.password);
    await page.goto("/verify");
    await page.getByTestId("vf-start-identity").click();
    const card = page.getByTestId("verification").first();
    await expect(card).toHaveAttribute("data-status", "draft");
    await expect(page.getByTestId("vf-submit")).toBeDisabled(); // ยังไม่มีเอกสาร
    await page.getByTestId("vf-file").setInputFiles({ name: "id.png", mimeType: "image/png", buffer: await png() });
    await expect(page.getByTestId("vf-doc-count")).toHaveText("1");
    // ไฟล์ปลอม (สกุลภาพแต่เนื้อหาไม่ใช่) ถูกปฏิเสธ
    await page.getByTestId("vf-file").setInputFiles({ name: "evil.png", mimeType: "image/png", buffer: Buffer.from("<script>alert(1)</script> not an image at all") });
    await expect(page.getByTestId("vf-error")).toBeVisible();
    await expect(page.getByTestId("vf-doc-count")).toHaveText("1");
    await page.getByTestId("vf-submit").click();
    await expect(card).toHaveAttribute("data-status", "pending");

    // โฉนดของประกาศ
    await page.getByTestId("vf-listing").selectOption(l.id);
    await page.getByTestId("vf-start-title").click();
    await expect(page.getByTestId("verification")).toHaveCount(2);
    await page.getByTestId("verification").filter({ has: page.locator('[data-subject="title_deed"]') }).count();
    const title = page.locator('[data-testid="verification"][data-subject="title_deed"]');
    await title.getByTestId("vf-file").setInputFiles({ name: "deed.png", mimeType: "image/png", buffer: await png() });
    await expect(title.getByTestId("vf-doc-count")).toHaveText("1");
    await title.getByTestId("vf-submit").click();
    await expect(title).toHaveAttribute("data-status", "pending");

    // คนอื่นอ่านเอกสาร/คำขอของเจ้าของไม่ได้ (ยิงตรงด้วย key ผู้ใช้)
    const oc = await userClient(other.email, other.password);
    expect((await oc.from("verifications").select("*")).data ?? []).toEqual([]);
    const row = (await sb.from("verifications").select("id, doc_paths").eq("user_id", owner.id).eq("subject", "identity").single()).data!;
    const dl = await oc.storage.from("private-docs").download(row.doc_paths[0]);
    expect(dl.error).toBeTruthy();
    expect((await anonClient().storage.from("private-docs").download(row.doc_paths[0])).error).toBeTruthy();
    expect((await oc.from("verifications").insert({ user_id: other.id, subject: "identity", status: "verified" })).error).toBeTruthy();
    // เจ้าของเองก็ตั้งสถานะ verified เองไม่ได้
    const ownerClient = await userClient(owner.email, owner.password);
    expect((await ownerClient.from("verifications").update({ status: "verified" }).eq("id", row.id).select("id")).data ?? []).toEqual([]);

    // เจ้าหน้าที่ตรวจ
    await page.context().clearCookies();
    await signIn(page, staff.email, staff.password);
    await page.goto("/admin/trust");
    await expect(mine(page, "q-verif", owner)).toHaveCount(2);
    const idCard = mine(page, "q-verif", owner).and(page.locator('[data-subject="identity"]'));
    const popup = page.waitForEvent("popup");
    await idCard.getByTestId("q-open-doc").first().click();
    const p = await popup;
    expect(p.url()).toContain("private-docs");
    await p.close();
    await expect.poll(async () => (await sb.from("doc_access_log").select("action").eq("verification_id", row.id).eq("action", "view")).data?.length).toBe(1);
    await idCard.getByTestId("q-reject").click(); // ไม่ใส่เหตุผล → ไม่ผ่านไม่ได้
    await expect(idCard.getByTestId("q-error")).toBeVisible();
    await idCard.getByTestId("q-verify").click();
    await expect(mine(page, "q-verif", owner)).toHaveCount(1);
    const deed = mine(page, "q-verif", owner).and(page.locator('[data-subject="title_deed"]'));
    await deed.getByTestId("q-verify").click();
    await expect(mine(page, "q-verif", owner)).toHaveCount(0);
    const ver = (await sb.from("verifications").select("status, reviewed_by, reviewed_at").eq("id", row.id).single()).data!;
    expect(ver.status).toBe("verified");
    expect(ver.reviewed_by).toBe(staff.id);
    expect((await sb.from("audit_log").select("action").eq("actor_id", staff.id).like("action", "verify.%")).data?.length).toBeGreaterThanOrEqual(3);

    // ป้ายขึ้นบนประกาศสาธารณะ (เจ้าของยืนยันประกาศเมื่อวานนี้ → ป้ายสด 90 วัน)
    await sb.from("listings").update({ last_confirmed_at: new Date().toISOString() }).eq("id", l.id).select("id");
    await page.context().clearCookies();
    await page.goto(`/p/${l.slug}`);
    await expect(page.getByTestId("badge-identity")).toBeVisible();
    await expect(page.getByTestId("badge-title")).toBeVisible();
    await expect(page.getByTestId("badge-fresh")).toBeVisible();
    await expect(page.getByTestId("badge-none")).toHaveCount(0);

    // ลบบัญชีผู้ที่ยื่นเอกสารไว้ต้องทำได้ (PDPA) — บันทึกการเปิดดูเอกสารลบตามคำขอ แต่ลบตรง ๆ ไม่ได้
    const logRow = (await sb.from("doc_access_log").select("id").eq("verification_id", row.id).limit(1)).data![0];
    expect((await sb.from("doc_access_log").delete().eq("id", logRow.id).select("id")).error).toBeTruthy();
    expect((await sb.from("doc_access_log").update({ action: "view" }).eq("id", logRow.id).select("id")).error).toBeTruthy();
    const gone = await createTempUser({ admin: false, roles: ["customer"] });
    const gv = await sb.from("verifications").insert({ user_id: gone.id, subject: "identity" }).select("id");
    await sb.from("doc_access_log").insert({ verification_id: gv.data![0].id, actor_id: gone.id, action: "upload", doc_path: "x/y.png" });
    await gone.cleanup();
    expect((await sb.from("verifications").select("id").eq("user_id", gone.id)).data ?? []).toEqual([]);

    // ห้ามตรวจเอกสารของตัวเอง
    await signIn(page, staff.email, staff.password);
    await page.goto("/verify");
    await page.getByTestId("vf-start-agent").click();
    await page.getByTestId("vf-file").setInputFiles({ name: "agent.png", mimeType: "image/png", buffer: await png() });
    await expect(page.getByTestId("vf-doc-count")).toHaveText("1");
    await page.getByTestId("vf-submit").click();
    await expect(page.getByTestId("verification")).toHaveAttribute("data-status", "pending");
    await page.goto("/admin/trust");
    await mine(page, "q-verif", staff).getByTestId("q-verify").click();
    await expect(mine(page, "q-verif", staff).getByTestId("q-error")).toBeVisible();
    expect((await sb.from("verifications").select("status").eq("user_id", staff.id).single()).data?.status).toBe("pending");
  } finally {
    const { data: vs } = await sb.from("verifications").select("doc_paths").in("user_id", [owner.id, staff.id, other.id]);
    const paths = (vs ?? []).flatMap((v) => v.doc_paths as string[]);
    if (paths.length) await sb.storage.from("private-docs").remove(paths);
    await deleteListings(ids);
    await owner.cleanup();
    await staff.cleanup();
    await other.cleanup();
  }
});

// ───────────────────────── แชต · นัดชม · ข้อเสนอ · ลีด · รีวิว · รายงาน ─────────────────────────
test("buyer chats, books a viewing, reviews after completion, makes an offer; owner works the pipeline", async ({ page, browser }, info) => {
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  const tag = info.project.name;
  try {
    const l = await seedListing({ ownerId: owner.id, title: `QA แชตนัดชม ${tag}`, offers: [{ type: "sale", price: 4_000_000 }] });
    ids.push(l.id);

    // เจ้าของแชตกับตัวเองไม่ได้
    const ownerPage = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined, locale: "th-TH" })).newPage();
    await signIn(ownerPage, owner.email, owner.password);
    await ownerPage.goto(`/p/${l.slug}`);
    await expect(ownerPage.getByTestId("contact-own")).toBeVisible();

    // ผู้ซื้อ: แชต
    await signIn(page, buyer.email, buyer.password);
    await page.goto(`/p/${l.slug}`);
    await page.getByTestId("ct-message").fill("สนใจทรัพย์นี้ค่ะ ขอทราบรายละเอียดเพิ่มเติมได้ไหม");
    await page.getByTestId("ct-send").click();
    await expect(page.getByTestId("ct-ok")).toBeVisible();
    await page.getByTestId("ct-open-messages").click();
    await page.waitForURL(/\/messages$/);
    await expect(page.getByTestId("conv-item")).toHaveCount(1);
    await expect(page.getByTestId("scam-note")).toContainText("02-141-5555");
    await page.getByTestId("conv-item").click();
    await expect(page.getByTestId("msg")).toHaveCount(1);
    await page.getByTestId("chat-input").fill("โอนมัดจำก่อนด่วน ไม่งั้นโดนจองไป");
    await page.getByTestId("chat-send").click();
    await expect(page.getByTestId("msg")).toHaveCount(2);

    // เจ้าของเห็นแจ้งเตือน + แชต + ข้อความเสี่ยงถูกเตือน + ลีดสร้างอัตโนมัติ
    await ownerPage.goto("/notifications");
    await expect(ownerPage.getByTestId("nt-list")).toContainText("มีข้อความใหม่");
    await ownerPage.goto("/messages");
    await ownerPage.getByTestId("conv-item").click();
    await expect(ownerPage.getByTestId("msg")).toHaveCount(2);
    await expect(ownerPage.getByTestId("msg-flagged")).toBeVisible();
    await ownerPage.getByTestId("chat-input").fill("ยินดีค่ะ นัดดูห้องได้เลย");
    await ownerPage.getByTestId("chat-send").click();
    await expect(ownerPage.getByTestId("msg")).toHaveCount(3);
    await ownerPage.goto("/owner/leads");
    await expect(ownerPage.getByTestId("lead")).toHaveCount(1);
    await expect(ownerPage.getByTestId("col-contacted").getByTestId("lead")).toHaveCount(1);

    // บุคคลที่สามอ่านบทสนทนา/นัด/ข้อเสนอ/ลีดไม่ได้ (ยิงตรง)
    const sc = await userClient(stranger.email, stranger.password);
    for (const table of ["conversations", "messages", "viewings", "price_offers", "leads", "notifications"]) {
      expect((await sc.from(table).select("*")).data ?? [], table).toEqual([]);
    }
    expect((await sc.from("messages").insert({ conversation_id: "00000000-0000-0000-0000-000000000000", sender_id: stranger.id, body: "x" })).error).toBeTruthy();

    // นัดชม: ผู้ซื้อขอ (วิดีโอ) → เจ้าของต้องใส่ลิงก์ https → ยืนยัน
    await page.goto(`/p/${l.slug}`);
    await page.getByTestId("ct-tab-view").click();
    await page.getByTestId("ct-view-kind").selectOption("video");
    const when = new Date(Date.now() + 3 * 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    await page.getByTestId("ct-view-when").fill(when);
    await page.getByTestId("ct-view-submit").click();
    await expect(page.getByTestId("ct-ok")).toBeVisible();
    await page.getByTestId("ct-view-submit").click(); // ซ้ำ → ปฏิเสธ
    await expect(page.getByTestId("ct-error")).toBeVisible();
    await ownerPage.goto("/viewings");
    await expect(ownerPage.getByTestId("viewing")).toHaveCount(1);
    await ownerPage.getByTestId("vw-confirm").click();
    await expect(ownerPage.getByTestId("vw-error")).toBeVisible(); // ไม่มีลิงก์วิดีโอ
    await ownerPage.getByTestId("vw-video-url").fill("http://insecure.example");
    await ownerPage.getByTestId("vw-confirm").click();
    await expect(ownerPage.getByTestId("vw-error")).toBeVisible();
    await ownerPage.getByTestId("vw-video-url").fill("https://meet.example.com/room-1");
    await ownerPage.getByTestId("vw-confirm").click();
    await expect(ownerPage.getByTestId("viewing")).toHaveAttribute("data-status", "confirmed");
    await page.goto("/viewings");
    await expect(page.getByTestId("viewing")).toHaveAttribute("data-status", "confirmed");
    await expect(page.getByTestId("calendar")).toBeVisible();
    await expect(page.getByRole("link", { name: "เข้าร่วมวิดีโอคอล" })).toHaveAttribute("href", "https://meet.example.com/room-1");
    await expect(page.getByTestId("review-form")).toHaveCount(0); // ยังไม่เสร็จสิ้น → รีวิวไม่ได้

    // เวลาผ่านไป (ย้ายเวลานัดไปอดีตด้วย service role) → เจ้าของปิดงาน → ผู้ซื้อรีวิว
    const v = (await sb.from("viewings").select("id").eq("listing_id", l.id).single()).data!;
    await sb.from("viewings").update({ starts_at: new Date(Date.now() - 3600_000).toISOString() }).eq("id", v.id).select("id");
    await ownerPage.goto("/viewings");
    await ownerPage.getByTestId("vw-complete").click();
    await expect(ownerPage.getByTestId("viewing")).toHaveAttribute("data-status", "completed");
    await page.goto("/viewings");
    await page.getByTestId("star-4").click();
    await page.getByTestId("review-comment").fill("เจ้าของสุภาพ ห้องตรงตามภาพ");
    await page.getByTestId("review-submit").click();
    await expect(page.getByTestId("vw-reviewed")).toBeVisible();
    await page.goto(`/p/${l.slug}`);
    await expect(page.getByTestId("rv-avg")).toHaveText("4.0");
    await expect(page.getByTestId("review")).toContainText("เจ้าของสุภาพ");
    // คนอื่นที่ไม่เคยนัดชมรีวิวไม่ได้ (ยิงตรงด้วยตาราง)
    expect((await sc.from("listing_reviews").insert({ listing_id: l.id, reviewer_id: stranger.id, viewing_id: v.id, rating: 5 })).error).toBeTruthy();

    // ข้อเสนอราคา: ผู้ซื้อเสนอ → เจ้าของเสนอกลับ → ผู้ซื้อตกลง
    await page.getByTestId("ct-tab-offer").click();
    await page.getByTestId("ct-offer-amount").fill("3600000");
    await page.getByTestId("ct-offer-submit").click();
    await expect(page.getByTestId("ct-ok")).toBeVisible();
    await page.getByTestId("ct-offer-amount").fill("3500000");
    await page.getByTestId("ct-offer-submit").click();
    await expect(page.getByTestId("ct-error")).toBeVisible(); // มีข้อเสนอค้างอยู่แล้ว
    await ownerPage.goto("/owner/leads");
    await expect(ownerPage.getByTestId("col-offer").getByTestId("lead")).toHaveCount(1);
    await ownerPage.getByTestId("offer-counter-input").fill("3800000");
    await ownerPage.getByTestId("offer-counter").click();
    await expect(ownerPage.getByTestId("lead-offer")).toContainText("เจ้าของเสนอกลับ");
    await page.goto("/offers");
    await expect(page.getByTestId("of-counter")).toContainText("3,800,000");
    await page.getByTestId("of-accept-counter").click();
    await expect(page.getByTestId("offer")).toHaveAttribute("data-status", "accepted");
    const accepted = (await sb.from("price_offers").select("amount_thb, status").eq("listing_id", l.id).single()).data!;
    expect(Number(accepted.amount_thb)).toBe(3_800_000);

    // ลีดเลื่อนขั้นโดยเจ้าของ + สถิติ
    await ownerPage.goto("/owner/leads");
    await ownerPage.getByTestId("lead-stage").selectOption("won");
    await expect(ownerPage.getByTestId("col-won").getByTestId("lead")).toHaveCount(1);
    await ownerPage.goto("/owner/stats");
    await expect(ownerPage.getByTestId("stat-row").first().getByTestId("st-leads")).toHaveText("1");
    await expect(ownerPage.getByTestId("stat-row").first().getByTestId("st-viewings")).toHaveText("1");
    await expect(ownerPage.getByTestId("stat-row").first().getByTestId("st-offers")).toHaveText("1");

    // ยอดเข้าชม: เปิดหน้าทรัพย์ในฐานะผู้ซื้อ → นับ (เจ้าของเปิดไม่นับ)
    const before = (await sb.from("listing_stats_daily").select("views").eq("listing_id", l.id)).data?.reduce((a, r) => a + r.views, 0) ?? 0;
    const fresh = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await fresh.goto(`/p/${l.slug}`);
    await expect.poll(async () => ((await sb.from("listing_stats_daily").select("views").eq("listing_id", l.id)).data ?? []).reduce((a, r) => a + r.views, 0)).toBe(before + 1);
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
    await ownerPage.context().close();
    await fresh.context().close();
  } finally {
    await deleteListings(ids);
    await buyer.cleanup();
    await owner.cleanup();
    await stranger.cleanup();
  }
});

test("reports reach staff and an actioned report unpublishes the listing; self-report and duplicates are refused", async ({ page, browser }, info) => {
  test.skip(desktopOnly(info));
  const reporter = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const staff = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA ถูกรายงาน" });
    ids.push(l.id);
    await signIn(page, reporter.email, reporter.password);
    await page.goto(`/p/${l.slug}`);
    await page.getByTestId("ct-tab-report").click();
    await page.getByTestId("ct-report-reason").selectOption("fraud");
    await page.getByTestId("ct-report-submit").click();
    await expect(page.getByTestId("ct-ok")).toBeVisible();
    await page.getByTestId("ct-report-submit").click();
    await expect(page.getByTestId("ct-error")).toBeVisible(); // รายงานซ้ำ

    const sa = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await signIn(sa, staff.email, staff.password);
    await sa.goto("/admin/trust?tab=reports");
    await expect(mine(sa, "q-report", reporter)).toHaveCount(1);
    await mine(sa, "q-report", reporter).getByTestId("q-report-action").click();
    await expect(mine(sa, "q-report", reporter)).toHaveCount(0);
    expect((await sb.from("listings").select("status").eq("id", l.id).single()).data?.status).toBe("archived");
    expect((await sb.from("listing_reports").select("status, reviewed_by").eq("listing_id", l.id).single()).data).toMatchObject({ status: "actioned", reviewed_by: staff.id });
    await page.goto("/notifications");
    await expect(page.getByTestId("nt-list")).toContainText("รายงานของคุณได้รับการตรวจแล้ว");
    await page.getByTestId("nt-mark-all").click();
    await expect(page.getByTestId("nt-list").locator('[data-unread="1"]')).toHaveCount(0);
    await sa.context().close();
  } finally {
    await deleteListings(ids);
    await reporter.cleanup();
    await owner.cleanup();
    await staff.cleanup();
  }
});

// ───────────────────────── Practical Living Score ─────────────────────────
test("practical living score shows facts only, separate from feng shui, and computes payment burden locally", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const good = await seedListing({ ownerId: owner.id, title: "QA คะแนนอยู่อาศัย ดี", offers: [{ type: "sale", price: 3_000_000 }], extra: { flood_risk: "none", noise_level: "quiet", building_condition: "new", lat: 13.7563, lng: 100.5018 } });
    const bare = await seedListing({ ownerId: owner.id, title: "QA คะแนนอยู่อาศัย ว่าง", offers: [{ type: "sale", price: 3_000_000 }], extra: { lat: null, lng: null } });
    ids.push(good.id, bare.id);
    await page.goto(`/p/${good.slug}`);
    await expect(page.getByTestId("living-panel")).toBeVisible();
    await expect(page.getByTestId("pls-flood")).toHaveText("100");
    await expect(page.getByTestId("pls-noise")).toHaveText("100");
    await expect(page.getByTestId("pls-condition")).toHaveText("100");
    const known = await page.getByTestId("living-known").innerText();
    expect(Number(known.split("/")[0])).toBeGreaterThanOrEqual(3); // OSM อาจดึงไม่ได้ในบางสภาพแวดล้อม → ไม่ล้ม แต่ต้องไม่เดา
    await page.getByTestId("pls-income").fill("20000");
    await expect(page.getByTestId("pls-burden-out")).toContainText("฿");
    expect(Number(await page.getByTestId("pls-burden-score").innerText())).toBeLessThan(100);
    expect(await serious(page)).toEqual([]);

    await page.goto(`/p/${bare.slug}`);
    await expect(page.getByTestId("living-known")).toHaveText("0/6");
    await expect(page.getByTestId("living-score")).toContainText("—"); // ไม่มีข้อมูล = ไม่ให้คะแนนลอย ๆ
    expect(await noHorizontalScroll(page)).toBe(true);
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});
