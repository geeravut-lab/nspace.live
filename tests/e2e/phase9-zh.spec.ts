import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
const ZH_TITLE = "QA9中文 曼谷河景公寓", ZH_DESC = "这是一套位于曼谷的河景公寓，交通便利，可通过 NSpace 预约看房。".repeat(3);
const base = () => process.env.E2E_BASE_URL ?? "http://localhost:3100";

test("zh listing content: cards + detail use the Chinese title/description, fall back to English, never blank; th/en unchanged", async ({ page, context }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const withZh = await seedListing({ ownerId: owner.id, title: "QA9 Riverside condo", type: "condo", extra: { title_zh: ZH_TITLE, description_zh: ZH_DESC } });
    const noZh = await seedListing({ ownerId: owner.id, title: "QA9 Plain house" });
    ids.push(withZh.id, noZh.id);

    await context.addCookies([{ name: "ns_lang", value: "zh", url: base() }]);
    await page.goto("/search?q=QA9");
    const cards = page.getByTestId("listing-card");
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: ZH_TITLE })).toHaveCount(1);
    await expect(cards.filter({ hasText: "QA9 Plain house EN" })).toHaveCount(1);   // ไม่มีจีน → อังกฤษ ไม่ว่าง
    expect(await noHorizontalScroll(page)).toBe(true);

    await page.goto(`/p/${withZh.slug}`);
    await expect(page.locator("h1")).toContainText(ZH_TITLE);
    await expect(page.locator("body")).toContainText("河景公寓");
    expect(await page.title()).toContain(ZH_TITLE);
    expect(await serious(page)).toEqual([]);

    await page.goto(`/p/${noZh.slug}`);
    await expect(page.locator("h1")).toContainText("QA9 Plain house EN");

    // ไทย/อังกฤษไม่เปลี่ยน
    for (const [ui, expected] of [["th", "QA9 Riverside condo"], ["en", "QA9 Riverside condo EN"]] as const) {
      await context.clearCookies({ name: "ns_lang" });
      await context.addCookies([{ name: "ns_lang", value: ui, url: base() }]);
      await page.goto(`/p/${withZh.slug}`);
      await expect(page.locator("h1")).toContainText(expected);
      await expect(page.locator("body")).not.toContainText(ZH_TITLE);
    }
  } finally { await deleteListings(ids); await owner.cleanup(); }
});

test("owner editor saves Chinese title/description (autosave); markup is refused", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  let id = "";
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA9 editor zh", status: "draft", offers: [{ type: "sale", price: 3_000_000 }] });
    id = l.id;
    await signIn(page, owner.email, owner.password);
    await page.goto(`/owner/${id}/edit`);
    await page.getByTestId("step-6").click();
    await page.getByTestId("f-title_zh").fill(ZH_TITLE);
    await page.getByTestId("f-description_zh").fill(ZH_DESC);
    await expect(page.getByTestId("save-state")).toHaveText("บันทึกอัตโนมัติแล้ว", { timeout: 20_000 });
    const row = (await sb.from("listings").select("title_zh, description_zh").eq("id", id).single()).data!;
    expect(row).toEqual({ title_zh: ZH_TITLE, description_zh: ZH_DESC });
    // markup ถูกปฏิเสธเหมือนช่องอื่น (ไม่เขียนลงฐานข้อมูล)
    await page.getByTestId("f-title_zh").fill("<b>x</b>中文");
    await page.waitForTimeout(3500);
    expect((await sb.from("listings").select("title_zh").eq("id", id).single()).data!.title_zh).toBe(ZH_TITLE);
  } finally { if (id) await deleteListings([id]); await owner.cleanup(); }
});

test("admin pages render in Chinese: no raw keys, no Thai left in headings", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    await context.addCookies([{ name: "ns_lang", value: "zh", url: base() }]);
    await signIn(page, admin.email, admin.password);
    for (const p of ["/admin", "/admin/status", "/admin/incidents", "/admin/audit", "/admin/analytics", "/admin/users", "/admin/partners", "/admin/pricing", "/admin/payments", "/admin/flags", "/admin/ai", "/admin/rules", "/admin/avatar"]) {
      const r = await page.goto(p);
      expect(r?.status(), p).toBe(200);
      const body = await page.locator("main").innerText();
      expect(/[一-鿿]/.test(body), `${p} has Chinese`).toBe(true);
      expect(body, `${p} raw key`).not.toMatch(/\b(?:adm|inc9|aud|pt|st|rp|rule|usr|an|ev|pr|pi|dev)_[a-z0-9_]+\b/);
      const heads = await page.locator("h1, h2").allInnerTexts();
      expect(heads.filter((h) => /[฀-๿]/.test(h)), `${p} Thai headings`).toEqual([]);
      expect(await noHorizontalScroll(page), `${p} scroll`).toBe(true);
    }
  } finally { await admin.cleanup(); }
});
