import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
const bottomGap = (page: Page) => page.getByTestId("thread").evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);

test("chat: composer stays pinned at the bottom above the bottom bar; thread opens scrolled to the newest message and stays there after sending", async ({ page }, info) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA10 แชตยาว" });
    ids.push(l.id);
    const conv = (await sb.from("conversations").insert({ listing_id: l.id, buyer_id: buyer.id, owner_id: owner.id }).select("id")).data![0].id as string;
    const base = Date.now() - 3 * 3600_000;
    const rows = Array.from({ length: 45 }, (_, i) => ({ conversation_id: conv, sender_id: i % 2 ? buyer.id : owner.id, body: `ข้อความที่ ${i + 1} ` + "ทดสอบความยาวของแชต ".repeat(i % 4 === 0 ? 4 : 1), created_at: new Date(base + i * 60_000).toISOString() }));
    expect((await sb.from("messages").insert(rows).select("id")).data).toHaveLength(45);
    // แจ้งเตือน "มีข้อความใหม่" ของแชตนี้ → เปิดแชตแล้วต้องถือว่าอ่านแล้ว
    expect((await sb.from("notifications").insert({ user_id: buyer.id, kind: "chat_message", href: `/messages/${conv}`, data: {} }).select("id")).data).toHaveLength(1);

    await signIn(page, buyer.email, buyer.password);
    await page.goto(`/messages/${conv}`);
    await expect(page.getByTestId("msg").last()).toContainText("ข้อความที่ 45");
    await expect.poll(() => bottomGap(page)).toBeLessThan(4);                    // เลื่อนไปข้อความล่าสุดแล้ว
    const vh = page.viewportSize()!.height;
    const form = (await page.getByTestId("chat-form").boundingBox())!;
    if (info.project.name === "mobile") {
      const bar = (await page.getByTestId("bottom-bar").boundingBox())!;
      expect(form.y + form.height).toBeLessThanOrEqual(bar.y + 1);               // ช่องพิมพ์+ปุ่มส่งอยู่เหนือ bottom bar พอดี ไม่ถูกบัง
      expect(bar.y - (form.y + form.height)).toBeLessThan(24);                   // ติดล่าง ไม่ลอยกลางหน้า
    } else {
      expect(form.y + form.height).toBeLessThanOrEqual(vh);
      expect(vh - (form.y + form.height)).toBeLessThan(48);
    }
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(4);            // ทั้งหน้าไม่ถูกเลื่อน มีแต่กล่องแชทที่เลื่อน
    const lastBox = (await page.getByTestId("msg").last().boundingBox())!;
    const thread = (await page.getByTestId("thread").boundingBox())!;
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(thread.y + thread.height + 1);
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
    // เปิดแชต = แจ้งเตือนของแชตนี้ถูกทำเครื่องหมายอ่านแล้ว
    await expect.poll(async () => (await sb.from("notifications").select("id").eq("user_id", buyer.id).is("read_at", null)).data?.length).toBe(0);
    // ส่งข้อความใหม่ → ยังอยู่ล่างสุดและเห็นข้อความใหม่
    await page.getByTestId("chat-input").fill("ส่งใหม่จากเทสต์");
    await page.getByTestId("chat-send").click();
    await expect(page.getByTestId("msg").last()).toContainText("ส่งใหม่จากเทสต์");
    await expect.poll(() => bottomGap(page)).toBeLessThan(4);
  } finally {
    await deleteListings(ids);
    await owner.cleanup(); await buyer.cleanup();
  }
});

test("contracts: first column is wide enough to read; overflow scrolls sideways on phones", async ({ page }, info) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const tenant = await createTempUser({ admin: false });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA10 สำนักงานให้เช่าพระราม 9 พื้นที่ 180 ตร.ม.", offers: [{ type: "rent", price: 85_000 }] });
    ids.push(l.id);
    const ins = await sb.from("contracts").insert({ listing_id: l.id, owner_id: owner.id, tenant_id: tenant.id, rent_thb: 85000, deposit_thb: 170000, start_date: "2026-09-29", end_date: "2027-09-24", status: "sent", terms_hash: "x" }).select("id");
    expect(ins.error?.message ?? "ok").toBe("ok");
    await signIn(page, tenant.email, tenant.password);
    await page.goto("/contracts");
    const row = page.getByTestId("contract-row").first();
    await expect(row).toBeVisible();
    const title = (await row.locator("p.font-medium").boundingBox())!;
    expect(title.width).toBeGreaterThanOrEqual(240);                               // เดิมแคบเหลือราว 90px ต่อคำ
    const sc = row.getByTestId("contract-scroll");
    const dims = await sc.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
    if (info.project.name === "mobile") {
      expect(dims.sw).toBeGreaterThan(dims.cw);                                    // ข้อมูลเกินจอ → เลื่อนได้
      await sc.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
      await expect.poll(() => sc.evaluate((e) => e.scrollLeft)).toBeGreaterThan(50);
      await sc.evaluate((e) => { e.scrollLeft = 0; });
      await expect(row.getByTestId("contract-open")).toBeAttached();
    } else {
      expect(dims.sw).toBeLessThanOrEqual(dims.cw + 1);                            // เดสก์ท็อปพอดี ไม่ต้องเลื่อน
    }
    expect(await noHorizontalScroll(page)).toBe(true);                             // หน้าไม่เลื่อนแนวนอน มีแต่การ์ดที่เลื่อน
    expect(await serious(page)).toEqual([]);
    // กดตรงไหนของการ์ดก็เปิดสัญญา (ไม่ต้องกดปุ่ม "เปิด") — กดที่ชื่อทรัพย์
    await row.locator("p.font-medium").click();
    await page.waitForURL(/\/contracts\/[0-9a-f-]{36}$/);
  } finally {
    await sb.from("contracts").delete().eq("listing_id", l0(ids));
    await deleteListings(ids);
    await owner.cleanup(); await tenant.cleanup();
  }
});
const l0 = (ids: string[]) => ids[0] ?? "00000000-0000-0000-0000-000000000000";

test("notifications: unread count on the bell and the menu item, opening an item marks it read, the bell opens the list", async ({ page }, info) => {
  const user = await createTempUser({ admin: false });
  const sb = adminClient();
  const mobile = info.project.name === "mobile";
  try {
    const ins = await sb.from("notifications").insert([
      { user_id: user.id, kind: "chat_message", href: "/search", data: {} },
      { user_id: user.id, kind: "price_drop", href: "/saved", data: {} },
      { user_id: user.id, kind: "chat_message", href: null, data: {} },
    ]).select("id");
    expect(ins.error?.message ?? "ok").toBe("ok");
    await signIn(page, user.email, user.password);
    await page.goto("/search");
    const bell = page.getByTestId(mobile ? "header-bell" : "sidebar-bell");
    await expect(bell.getByTestId(mobile ? "header-bell-count" : "sidebar-bell-count")).toHaveText("3");
    if (mobile) await expect(page.getByTestId("more-dot")).toBeVisible();
    else await expect(page.getByTestId("nav-unread")).toHaveText("3");
    // กดกระดิ่ง → หน้าการแจ้งเตือน
    await bell.click();
    await page.waitForURL(/\/notifications$/);
    await expect(page.getByTestId("nt-item")).toHaveCount(3);
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);
    // กดรายการที่มีปลายทาง → ไปหน้านั้นและถูกทำเครื่องหมายอ่านแล้วทันที (ไม่ต้องกด "อ่านทั้งหมดแล้ว")
    await page.locator('[data-testid="nt-item"][data-unread="1"] [data-testid="nt-open"]').first().click();
    await page.waitForURL((u) => !u.pathname.startsWith("/notifications"));
    await expect.poll(async () => (await sb.from("notifications").select("id").eq("user_id", user.id).is("read_at", null)).data?.length).toBe(2);
    await page.goto("/notifications");
    await expect(bell.getByTestId(mobile ? "header-bell-count" : "sidebar-bell-count")).toHaveText("2");
    // รายการที่ไม่มีปลายทาง: กดแล้วอ่านแล้วเช่นกัน
    await page.getByTestId("nt-read").first().click();
    await expect(bell.getByTestId(mobile ? "header-bell-count" : "sidebar-bell-count")).toHaveText("1");
    // อ่านทั้งหมด → กระดิ่งไม่มีเลข
    await page.getByTestId("nt-mark-all").click();
    await expect(bell.locator('[data-testid$="-count"]')).toHaveCount(0);
    expect((await sb.from("notifications").select("id").eq("user_id", user.id).is("read_at", null)).data).toHaveLength(0);
    // ปลายทางจากฐานข้อมูลเท่านั้น: เปิดของคนอื่น/ไอดีมั่ว → กลับหน้ารายการ ไม่ error
    const r = await page.request.get("/notifications/open/00000000-0000-0000-0000-000000000000", { maxRedirects: 0 });
    expect([302, 303, 307]).toContain(r.status());
    expect(r.headers()["location"] ?? "").toContain("/notifications");
  } finally { await user.cleanup(); }
});

test("chat: a very long conversation (>300 messages) still opens on the NEWEST messages (used to show the oldest 300)", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA10 แชตยาวมาก" });
    ids.push(l.id);
    const conv = (await sb.from("conversations").insert({ listing_id: l.id, buyer_id: buyer.id, owner_id: owner.id }).select("id")).data![0].id as string;
    const base = Date.now() - 5 * 3600_000;
    const rows = Array.from({ length: 320 }, (_, i) => ({ conversation_id: conv, sender_id: i % 2 ? buyer.id : owner.id, body: `ข้อความที่ ${i + 1}`, created_at: new Date(base + i * 1000).toISOString() }));
    expect((await sb.from("messages").insert(rows).select("id")).data).toHaveLength(320);
    await signIn(page, buyer.email, buyer.password);
    await page.goto(`/messages/${conv}`);
    await expect(page.getByTestId("msg").last()).toContainText("ข้อความที่ 320");
    await expect(page.getByTestId("msg")).toHaveCount(300);
    await expect(page.getByTestId("msg").first()).toContainText("ข้อความที่ 21");
  } finally {
    await deleteListings(ids);
    await owner.cleanup(); await buyer.cleanup();
  }
});
