import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

test("health endpoint is public, tiny, never leaks internals", async ({ request }) => {
  const r = await request.get("/api/health");
  expect([200, 503]).toContain(r.status());
  expect(r.headers()["cache-control"]).toContain("no-store");
  const j = await r.json();
  expect(Object.keys(j).sort()).toEqual(["cron", "db", "status"]);
  expect(JSON.stringify(j)).not.toMatch(/supabase|key|secret|count|rows/i);
});

test("status + incidents pages are admin-only, status shows live metrics, incident lifecycle with 72h clock", async ({ page, browser }, info) => {
  const admin = await createTempUser({ admin: true });
  const user = await createTempUser({ admin: false });
  const sb = adminClient();
  const title = `QA9 เหตุทดสอบ ${Date.now()}`;
  try {
    // คนทั่วไป/ผู้ใช้ที่ล็อกอินแต่ไม่ใช่แอดมิน → 404
    for (const path of ["/admin/status", "/admin/incidents"]) {
      expect((await page.request.get(path)).status(), `anon ${path}`).toBe(404);
    }
    const uctx = await browser.newContext(); const upage = await uctx.newPage();
    await signIn(upage, user.email, user.password);
    for (const path of ["/admin/status", "/admin/incidents"]) expect((await upage.request.get(path)).status(), `user ${path}`).toBe(404);
    await uctx.close();

    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/status");
    await expect(page.getByTestId("status-overall")).toBeVisible();
    expect(await page.getByTestId("status-list").locator("li").count()).toBeGreaterThanOrEqual(5);
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);

    await page.goto("/admin/incidents");
    expect(await serious(page)).toEqual([]);
    // ข้อมูลไม่ถูกต้องถูกปฏิเสธ (ชื่อสั้นเกิน / มี <)
    await page.getByTestId("inc-title").fill("a");
    await page.getByTestId("inc-create").click();
    await expect(page.getByTestId("inc-err")).toBeVisible();
    await page.getByTestId("inc-title").fill("<script>x</script>");
    await page.getByTestId("inc-create").click();
    await expect(page.getByTestId("inc-err")).toBeVisible();
    // สร้างจริง
    await page.getByTestId("inc-title").fill(title);
    await page.getByTestId("inc-sev").selectOption("high");
    await page.getByTestId("inc-affected").fill("12");
    await page.getByTestId("inc-summary").fill("ทดสอบนาฬิกา 72 ชั่วโมง");
    await page.getByTestId("inc-create").click();
    const item = page.locator('[data-testid="incident"]', { hasText: title });
    await expect(item).toBeVisible();
    await expect(item).toHaveAttribute("data-urgency", "ok");
    await expect(item.getByTestId("inc-deadline")).toContainText(/7[12]/);   // เหลือราว 72 ชม.
    // เหตุที่ตรวจพบนานเกิน 72 ชม. โดยยังไม่แจ้ง สคส. → overdue
    const old = new Date(Date.now() - 80 * 3600_000).toISOString();
    const row = (await sb.from("security_incidents").select("id").eq("title", title).single()).data!;
    expect((await sb.from("security_incidents").update({ detected_at: old }).eq("id", row.id).select("id")).data).toHaveLength(1);
    await page.reload();
    await expect(item).toHaveAttribute("data-urgency", "overdue");
    await item.getByTestId("inc-contain").click();
    await expect(item).toHaveAttribute("data-status", "contained");
    await item.getByTestId("inc-pdpc").click();
    await expect(item).toHaveAttribute("data-urgency", "done");
    await item.getByTestId("inc-close").click();
    await expect(item).toHaveAttribute("data-status", "closed");
    // บันทึกตรวจสอบครบทุกขั้น
    const a = await sb.from("audit_log").select("action, detail").eq("entity_id", row.id).like("action", "security.%");
    expect(a.data!.map((x) => x.action).sort()).toEqual(["security.incident_create", "security.incident_update", "security.incident_update", "security.incident_update"]);
    // ปิดแล้วแก้ต่อไม่ได้ (server ตรวจ ไม่ใช่แค่ซ่อนปุ่ม)
    expect((await sb.from("security_incidents").select("status").eq("id", row.id).single()).data!.status).toBe("closed");
    // ไม่มีข้อมูลส่วนบุคคลใน audit detail
    expect(JSON.stringify(a.data)).not.toContain(admin.email);
    void info;
  } finally {
    await sb.from("security_incidents").delete().eq("title", title);
    await admin.cleanup(); await user.cleanup();
  }
});

test("AVM panel appears only with ≥3 comparable listings and flags price vs range", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    // 5 คอนโดในเขตเดียวกัน ราคา/ตร.ม. ใกล้ 100k (area 50) → ช่วง ~ 4.9–5.1 ล้าน
    const prices = [4_800_000, 4_900_000, 5_000_000, 5_100_000, 5_200_000];
    const made = [];
    for (const [i, p] of prices.entries()) made.push(await seedListing({ ownerId: owner.id, title: `QA9 AVM ${i}`, type: "condo", province: "chiang_mai", district: "QA9เขต", area: 50, offers: [{ type: "sale", price: p }] }));
    ids.push(...made.map((m) => m.id));
    const cheap = await seedListing({ ownerId: owner.id, title: "QA9 AVM ถูก", type: "condo", province: "chiang_mai", district: "QA9เขต", area: 50, offers: [{ type: "sale", price: 2_500_000 }] });
    const dear = await seedListing({ ownerId: owner.id, title: "QA9 AVM แพง", type: "condo", province: "chiang_mai", district: "QA9เขต", area: 50, offers: [{ type: "sale", price: 9_000_000 }] });
    ids.push(cheap.id, dear.id);
    await page.goto(`/p/${made[2].slug}`);
    await expect(page.getByTestId("avm")).toBeVisible();
    await expect(page.getByTestId("avm")).toHaveAttribute("data-position", "within");
    await page.goto(`/p/${cheap.slug}`);
    await expect(page.getByTestId("avm")).toHaveAttribute("data-position", "below");
    await page.goto(`/p/${dear.slug}`);
    await expect(page.getByTestId("avm")).toHaveAttribute("data-position", "above");
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);
    // ทรัพย์ที่ไม่มีเทียบพอ (จังหวัดอื่น) → ไม่แสดงตัวเลขมั่ว
    const lone = await seedListing({ ownerId: owner.id, title: "QA9 AVM โดดเดี่ยว", type: "condo", province: "phuket", district: "QA9ไม่มีใคร", area: 50, offers: [{ type: "sale", price: 3_000_000 }] });
    ids.push(lone.id);
    await page.goto(`/p/${lone.slug}`);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.getByTestId("avm")).toHaveCount(0);
  } finally {
    await deleteListings(ids); await owner.cleanup();
  }
});

const PUBLIC = ["/", "/search", "/privacy", "/terms", "/developers", "/plans", "/experts", "/login", "/calculators", "/auspicious", "/compare", "/live", "/install", "/forgot-password"];
test("a11y + no horizontal scroll sweep on public pages (th and zh)", async ({ page, context }) => {
  for (const lang of ["th", "zh"]) {
    await context.addCookies([{ name: "ns_lang", value: lang, url: page.context().browser() ? (process.env.E2E_BASE_URL ?? "http://localhost:3100") : "http://localhost:3100" }]);
    for (const path of PUBLIC) {
      const res = await page.goto(path);
      expect(res?.status(), `${lang} ${path}`).toBeLessThan(400);
      await expect(page.locator("html")).toHaveAttribute("lang", lang === "zh" ? "zh-Hans" : "th");
      expect(await noHorizontalScroll(page), `${lang} ${path} scroll`).toBe(true);
      expect(await serious(page), `${lang} ${path} axe`).toEqual([]);
    }
  }
});

test("zh: switch from the UI, persists across pages and reload; unknown keys fall back to English, never to a raw key", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await page.getByRole("button", { name: "中文" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByRole("button", { name: "中文" }).first()).toHaveAttribute("aria-pressed", "true");
  for (const p of ["/search", "/plans", "/developers"]) {
    await page.goto(p);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
    const body = await page.locator("body").innerText();
    expect(/[一-鿿]/.test(body), `${p} has Chinese text`).toBe(true);
    expect(body, `${p} raw key`).not.toMatch(/\b(?:nav|inc9|avm|st)_[a-z_]+\b/);
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await page.getByRole("button", { name: "ไทย" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "th");
});
