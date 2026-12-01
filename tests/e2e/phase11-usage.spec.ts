import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);

// เบราว์เซอร์ทดสอบมี UA "HeadlessChrome" ซึ่งระบบถือเป็นบอท — เทสต์พฤติกรรมลูกค้าจริงต้องใช้ UA ปกติ
const HUMAN_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const sb = adminClient();

async function maxId(): Promise<number> {
  const { data } = await sb.from("usage_events").select("id").order("id", { ascending: false }).limit(1);
  return (data?.[0]?.id as number | undefined) ?? 0;
}
type Row = { id: number; kind: string; key: string; key2: string | null; key3: string | null; band: string | null; n_results: number | null; user_id: string | null };
async function since(id: number, kind?: string): Promise<Row[]> {
  let q = sb.from("usage_events").select("id, kind, key, key2, key3, band, n_results, user_id").gt("id", id).order("id");
  if (kind) q = q.eq("kind", kind);
  return ((await q).data ?? []) as Row[];
}
/** ลบเฉพาะแถวที่เทสต์นี้สร้าง (id หลังจุดเริ่ม + ตรงคีย์ที่ทดสอบ) — ไม่แตะข้อมูลช่วงอื่น */
async function cleanSince(id: number, userIds: string[] = []) {
  const rows = await since(id);
  const mine = rows.filter((r) => r.user_id == null || userIds.includes(r.user_id));
  if (mine.length) await sb.from("usage_events").delete().in("id", mine.map((r) => r.id));
  for (const u of userIds) await sb.from("usage_events").delete().eq("user_id", u);
}

test("collection: guests are counted anonymously, with real tool/menu keys; bots and bad keys are ignored", async ({ browser }) => {
  const start = await maxId();
  const guest = await browser.newContext({ userAgent: HUMAN_UA, viewport: { width: 390, height: 844 }, locale: "th-TH" });
  try {
    const page = await guest.newPage();
    await page.goto("/calculators");
    await expect.poll(async () => (await since(start, "nav")).some((r) => r.key === "calculators")).toBe(true);
    await expect.poll(async () => (await since(start, "tool")).some((r) => r.key === "calc_mortgage")).toBe(true);   // เปิดเครื่องคำนวณ = แบบแรก
    await page.getByTestId("calc-tab-yield").click();
    await expect.poll(async () => (await since(start, "tool")).some((r) => r.key === "calc_yield")).toBe(true);      // กดแท็บ = ใช้แบบนั้น
    const rows = await since(start);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.user_id, "guest rows carry no user id").toBeNull();

    // คีย์นอกรายการอนุญาต / ข้อมูลเสีย → ไม่บันทึก
    const before = (await since(start)).length;
    const post = (body: string) => page.request.post("/api/usage", { data: body, headers: { "content-type": "application/json", "user-agent": HUMAN_UA } });
    for (const b of ['{"kind":"nav","key":"admin"}', '{"kind":"nav","key":"admin-flags"}', '{"kind":"tool","key":"evil_key"}', '{"kind":"search","key":"condo"}', "not json", '{"kind":"tool"}']) {
      expect((await post(b)).status(), b).toBe(204);
    }
    await page.waitForTimeout(800);
    expect((await since(start)).length).toBe(before);

    // บอท (UA เริ่มต้นของเบราว์เซอร์ทดสอบ = HeadlessChrome) ไม่ถูกนับ
    const bot = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const bp = await bot.newPage();
    const b0 = (await since(start)).length;
    await bp.goto("/calculators");
    await bp.waitForTimeout(1500);
    expect((await since(start)).length).toBe(b0);
    await bot.close();
  } finally { await guest.close(); await cleanSince(start); }
});

test("collection: signed-in customers carry their id; admins/staff are not counted", async ({ browser }) => {
  const start = await maxId();
  const customer = await createTempUser({ admin: false, roles: ["customer"] });
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    const cc = await browser.newContext({ userAgent: HUMAN_UA, viewport: { width: 390, height: 844 }, locale: "th-TH" });
    const cp = await cc.newPage();
    await signIn(cp, customer.email, customer.password);
    await cp.goto("/saved");
    await expect.poll(async () => (await since(start, "nav")).some((r) => r.key === "saved" && r.user_id === customer.id)).toBe(true);

    const ac = await browser.newContext({ userAgent: HUMAN_UA, viewport: { width: 390, height: 844 }, locale: "th-TH" });
    const ap = await ac.newPage();
    await signIn(ap, admin.email, admin.password);
    await ap.goto("/calculators");
    await ap.goto("/search?type=condo");
    await ap.waitForTimeout(2500);
    expect((await since(start)).filter((r) => r.user_id === admin.id)).toEqual([]);   // แอดมิน/ทีมงานไม่นับเป็นพฤติกรรมลูกค้า
    await cc.close(); await ac.close();
  } finally { await cleanSince(start, [customer.id, admin.id]); await customer.cleanup(); await admin.cleanup(); }
});

test("search: filters, price band and zero-result are recorded; impressions are counted per listing", async ({ browser }) => {
  const start = await maxId();
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  const guest = await browser.newContext({ userAgent: HUMAN_UA, viewport: { width: 390, height: 844 }, locale: "th-TH" });
  try {
    const token = `qa11uniq${Date.now().toString(36)}`;
    const l = await seedListing({ ownerId: owner.id, title: `บ้านทดสอบ ${token}`, type: "house", offers: [{ type: "sale", price: 2_500_000 }] });
    ids.push(l.id);
    const page = await guest.newPage();
    await page.goto("/search?type=condo&mode=buy&province=bangkok&max=2500000");
    await expect.poll(async () => (await since(start, "search")).some((r) => r.key === "condo" && r.key2 === "buy" && r.key3 === "bangkok" && r.band === "b2")).toBe(true);
    await page.goto("/search?mode=rent&max=15000");
    await expect.poll(async () => (await since(start, "search")).some((r) => r.key === "any" && r.key2 === "rent" && r.band === "r1")).toBe(true);
    // ค้นแล้วไม่พบ: คำค้นที่ไม่มีในระบบ → n_results = 0
    await page.goto("/search?q=zzqa11nomatch");
    await expect.poll(async () => (await since(start, "search")).some((r) => r.n_results === 0)).toBe(true);
    // ค้นด้วยชื่อเฉพาะ → ทรัพย์ถูกนับ impression
    await page.goto(`/search?q=${token}`);
    await expect(page.getByText(`บ้านทดสอบ ${token}`).first()).toBeVisible();
    await expect.poll(async () => Number((await sb.from("listing_stats_daily").select("impressions").eq("listing_id", l.id).maybeSingle()).data?.impressions ?? 0)).toBeGreaterThanOrEqual(1);
    // หน้าค้นหาเปล่า (ไม่มีเงื่อนไข) ไม่นับเป็นการค้นหา
    const n0 = (await since(start, "search")).length;
    await page.goto("/search");
    await page.waitForTimeout(1200);
    expect((await since(start, "search")).length).toBe(n0);
    // RPC ช่องว่างอุปทาน: เห็น zero-result และมี supply/ratio
    const gap = (await sb.rpc("admin_search_gap", { p_days: 7, p_dir: "desc", p_limit: 100 })).data as { zero_results: number }[];
    expect(gap.some((g) => Number(g.zero_results) >= 1)).toBe(true);
  } finally { await guest.close(); await deleteListings(ids); await owner.cleanup(); await cleanSince(start); }
});

test("admin reports: every table sorts high→low and low→high; CSV export works and is audited; non-admins get 404", async ({ page, browser }) => {
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const customer = await createTempUser({ admin: false, roles: ["customer"] });
  const sbA = adminClient();
  try {
    // ข้อมูลตัวอย่างที่ทราบค่า (ผูกกับผู้ใช้ทดสอบ → ลบได้เมื่อจบ)
    const rows = [...Array(3).fill("search"), ...Array(2).fill("saved"), "compare"].map((k) => ({ kind: "nav", key: k, user_id: customer.id }));
    rows.push(...[...Array(2).fill("compass_tool"), "calc_yield"].map((k) => ({ kind: "tool", key: k, user_id: customer.id })));
    expect((await sbA.from("usage_events").insert(rows).select("id")).error).toBeNull();

    // ผู้ที่ไม่ใช่แอดมิน: 404 ทั้งหน้าและ CSV
    const cc = await browser.newContext({ locale: "th-TH" });
    const cp = await cc.newPage();
    await signIn(cp, customer.email, customer.password);
    for (const path of ["/admin/analytics/usage", "/admin/analytics/market", "/admin/analytics/export?table=a&days=30&dir=desc"]) expect((await cp.goto(path))?.status(), path).toBe(404);
    await cc.close();

    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/analytics/usage");
    for (const s of ["sec-a", "sec-b", "sec-c", "sec-d", "sec-e"]) await expect(page.getByTestId(s)).toBeVisible();
    await expect(page.getByTestId("us-privacy")).toContainText("ไม่ระบุตัวตน");
    // เรียงลำดับ: อ่านค่าคอลัมน์ตัวเลขของทุกตารางแล้วตรวจว่าเรียงถูกทิศ
    const colOf = async (tbl: string, col: number) => (await page.locator(`[data-testid="${tbl}"] tbody tr td:nth-child(${col})`).allInnerTexts()).map((x) => Number(x.replace(/[^\d.-]/g, "")));
    const mono = (xs: number[], dir: "asc" | "desc") => xs.every((x, i) => i === 0 || (dir === "desc" ? xs[i - 1] >= x : xs[i - 1] <= x));
    const specs: [string, string, number, string][] = [["a", "tbl-a", 2, "a"], ["b", "tbl-b", 4, "b"], ["c", "tbl-c", 2, "c"], ["d", "tbl-d", 2, "d"], ["e", "tbl-e", 2, "e"]];
    for (const [sec, tbl, col, param] of specs) {
      for (const dir of ["desc", "asc"] as const) {
        await page.goto(`/admin/analytics/usage?days=30&${param}=${dir}`);
        await expect(page.getByTestId(`sec-${sec}-${dir}`)).toHaveAttribute("aria-current", "true");
        const xs = await colOf(tbl, col);
        expect(xs.length, `${tbl} has rows`).toBeGreaterThan(0);
        expect(mono(xs, dir), `${tbl} ${dir}: ${xs.join(",")}`).toBe(true);
      }
    }
    // ปุ่มสลับเรียงทำงานจริง (A: มาก→น้อย แล้วกดน้อย→มาก)
    await page.goto("/admin/analytics/usage?days=30");
    await page.getByTestId("sec-a-asc").click();
    await expect(page).toHaveURL(/a=asc/);
    expect(mono(await colOf("tbl-a", 2), "asc")).toBe(true);
    // ตัวอย่างที่ทราบค่า: ในช่วง 30 วัน search ≥ 3 ครั้ง และ compass_tool ≥ 2 ครั้ง
    await page.goto("/admin/analytics/usage?days=30&a=desc&e=desc");
    expect(Number(await page.locator('[data-testid="tbl-a"] [data-key="search"]').locator("xpath=ancestor::tr/td[2]").innerText())).toBeGreaterThanOrEqual(3);
    expect(Number(await page.locator('[data-testid="tbl-e"] [data-key="compass_tool"]').locator("xpath=ancestor::tr/td[2]").innerText())).toBeGreaterThanOrEqual(2);
    expect(await noHorizontalScroll(page)).toBe(true);                   // ตารางกว้างเลื่อนในกล่อง ไม่ทำให้หน้าเลื่อนแนวนอน
    expect(await new AxeBuilder({ page }).disableRules(["region"]).analyze().then((r) => r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}`))).toEqual([]);

    // CSV
    const res = await page.request.get("/admin/analytics/export?table=a&days=30&dir=desc");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const csv = await res.text();
    expect(csv.startsWith("﻿menu,hits,signed_in_users,guest_hits")).toBe(true);
    expect(csv).toContain("search,");
    expect((await page.request.get("/admin/analytics/export?table=zzz&days=30")).status()).toBe(400);
    await expect.poll(async () => (await sbA.from("audit_log").select("action").eq("actor_id", admin.id).eq("action", "analytics.export")).data?.length ?? 0).toBeGreaterThanOrEqual(1);

    // หน้า "ประสิทธิภาพตลาด" (F1–F6)
    await page.goto("/admin/analytics/market");
    for (const s of ["sec-f1", "sec-f2", "sec-f4", "sec-f5", "sec-f6"]) await expect(page.getByTestId(s)).toBeVisible();
    await expect(page.getByTestId("f5-chats")).toBeVisible();
    await expect(page.getByTestId("tbl-f6")).toBeVisible();
    for (const [param, tbl, col] of [["f4t", "tbl-f4t", 2], ["f4p", "tbl-f4p", 2], ["f2", "tbl-f2", 3]] as const) {
      for (const dir of ["desc", "asc"] as const) {
        await page.goto(`/admin/analytics/market?days=30&${param}=${dir}`);
        const xs = await colOf(tbl, col);
        expect(mono(xs, dir), `${tbl} ${dir}: ${xs.join(",")}`).toBe(true);
      }
    }
    for (const t of ["f1", "f4t", "f4p", "f6", "b", "c", "d", "e"]) expect((await page.request.get(`/admin/analytics/export?table=${t}&days=90&dir=asc`)).status(), t).toBe(200);
    expect(await noHorizontalScroll(page)).toBe(true);
    // แท็บเชื่อมกัน
    await page.getByTestId("an-tab-overview").click();
    await expect(page).toHaveURL(/\/admin\/analytics$/);
  } finally {
    await sbA.from("usage_events").delete().eq("user_id", customer.id);
    await admin.cleanup(); await customer.cleanup();
  }
});

test("retention: usage rows older than 13 months are deleted by the cleanup rule, newer ones stay", async ({ request }) => {
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  try {
    const ins = await sb.from("usage_events").insert([
      { kind: "nav", key: "search", day: day(420), user_id: u.id },   // เกิน 396 วัน → ต้องถูกลบ
      { kind: "nav", key: "search", day: day(380), user_id: u.id },   // ยังอยู่ในช่วง 13 เดือน → ต้องอยู่
    ]).select("id");
    expect(ins.error).toBeNull();
    const secret = process.env.CRON_SECRET;
    test.skip(!secret, "CRON_SECRET is not configured here");
    const r = await request.post("/api/cron/tick", { headers: { authorization: `Bearer ${secret}` } });
    expect(r.status()).toBe(200);
    const left = (await sb.from("usage_events").select("day").eq("user_id", u.id)).data ?? [];
    expect(left.map((x) => x.day)).toEqual([day(380)]);
  } finally { await sb.from("usage_events").delete().eq("user_id", u.id); await u.cleanup(); }
});

test("privacy: usage_events is closed to the public API (RLS) and the policy text explains the statistics", async ({ page }) => {
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const { userClient, anonClient } = await import("./helpers");
    const anon = anonClient();
    expect((await anon.from("usage_events").select("id").limit(1)).error).toBeTruthy();
    expect((await anon.from("usage_events").insert({ kind: "nav", key: "search" })).error).toBeTruthy();
    const uc = await userClient(u.email, u.password);
    expect((await uc.from("usage_events").select("id").limit(1)).error).toBeTruthy();
    expect((await uc.rpc("admin_usage_rank", { p_kind: "nav", p_days: 30, p_dir: "desc", p_limit: 5 })).error).toBeTruthy();
    expect((await uc.rpc("bump_listing_impressions", { p_ids: [] })).error).toBeTruthy();
    await page.goto("/privacy");
    await expect(page.getByText(/สถิติการใช้งานแบบไม่ระบุตัวตน/)).toBeVisible();
  } finally { await u.cleanup(); }
});
