import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);

/** เทสต์ "AI ใช้ไม่ได้" ต้องไม่ไปลบกุญแจที่แอดมินตั้งไว้ — ถ้ามีกุญแจใน DB หรือในตัวแปรแวดล้อมของเซิร์ฟเวอร์ทดสอบ ให้ข้ามเทสต์นี้ */
async function requireNoAiKeys(sb: ReturnType<typeof adminClient>) {
  const keys = (await sb.from("ai_settings").select("keys_enc").eq("id", 1).single()).data?.keys_enc ?? {};
  test.skip(Object.keys(keys).length > 0 || Boolean(process.env.ANTHROPIC_API_KEY || process.env.GOOGLE_AI_API_KEY), "AI keys are configured here; this test needs an unconfigured provider and will not modify them");
}
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

test("AI search without any AI key still works from the user's own words (rules), opens the filter drawer, never invents buy/rent or 0 budgets", async ({ page }) => {
  const u = await createTempUser({ admin: false });
  const sb = adminClient();
  try {
    await requireNoAiKeys(sb);
    await signIn(page, u.email, u.password);
    await page.goto("/search");
    await expect(page.getByTestId("filters-toggle")).not.toBeChecked();
    await page.getByTestId("nl-q").fill("บ้านเดี่ยวนนทบุรี งบไม่เกิน 5 ล้าน 3 ห้องนอน");
    await page.getByTestId("nl-go").click();
    await page.waitForURL(/type=house/);
    const q = new URL(page.url()).searchParams;
    expect(q.get("province")).toBe("nonthaburi");
    expect(q.get("max")).toBe("5000000");
    expect(q.get("beds")).toBe("3");
    expect(q.has("mode")).toBe(false);                     // ผู้ใช้ไม่ได้พูดว่าซื้อ/เช่า
    await expect(page.getByTestId("nl-error")).toHaveCount(0);
    await expect(page.getByTestId("filters-toggle")).toBeChecked();   // ตัวกรองเปิดเองเมื่อมีตัวกรอง (เดิมค้างปิดหลังนำทางฝั่งไคลเอนต์)
    // คำเดียว "โรงแรม" → ประเภทโรงแรมเท่านั้น ไม่มี งบ 0 / ซื้อ / ห้องนอน 0
    await page.getByTestId("nl-q").fill("โรงแรม");
    await page.getByTestId("nl-go").click();
    await page.waitForURL((x) => new URL(x).searchParams.get("type") === "hotel" && !new URL(x).searchParams.has("max"));
    const h = new URL(page.url()).searchParams;
    expect([...h.keys()].sort()).toEqual(["type"]);
    // ข้อความที่จับเงื่อนไขไม่ได้เลย → ค้นด้วยคำค้นตรง ๆ แทนการแจ้งผิดพลาด
    await page.getByTestId("nl-q").fill("ใกล้ตลาดนัดจตุจักร");
    await page.getByTestId("nl-go").click();
    await page.waitForURL(/q=/);
    expect(new URL(page.url()).searchParams.get("q")).toBe("ใกล้ตลาดนัดจตุจักร");
    expect(await noHorizontalScroll(page)).toBe(true);
  } finally { await u.cleanup(); }
});

test("zero results: the page says which condition to drop and how many listings that finds", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA9 Relax Hotel", type: "hotel", province: "krabi", offers: [{ type: "sale", price: 12_000_000 }] });
    ids.push(l.id);
    // เงื่อนไขที่ซ่อนอยู่: "เช่า" (ทรัพย์นี้มีแต่ขาย) → เสนอให้ตัด "ซื้อ/เช่า" และพบ 1 รายการ
    await page.goto("/search?mode=rent&type=hotel&province=krabi");
    await expect(page.getByTestId("no-results")).toBeVisible();
    const opts = page.getByTestId("relax-opt");
    await expect(opts).toHaveCount(1);
    await expect(opts.first()).toHaveAttribute("data-drop", "mode");
    await expect(opts.first()).toContainText("1");
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);
    await opts.first().click();
    await expect(page.getByTestId("listing-card").filter({ hasText: "QA9 Relax Hotel" })).toHaveCount(1);
    await expect(page.getByTestId("filters-toggle")).toBeChecked();
    // งบต่ำเกินไป → เสนอให้ตัดงบ
    await page.goto("/search?type=hotel&province=krabi&max=500000");
    await expect(page.locator('[data-testid="relax-opt"][data-drop="budget"]')).toBeVisible();
    await expect(page.locator('[data-testid="relax-opt"][data-drop="type"]')).toHaveCount(0);   // ตัดประเภทแล้วก็ยังไม่พบ → ไม่เสนอ
  } finally { await deleteListings(ids); await owner.cleanup(); }
});

test("assistant still answers from the database when the AI provider is unavailable (no key / credit exhausted); greetings give a clear error", async ({ page }) => {
  const u = await createTempUser({ admin: false });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    await requireNoAiKeys(sb);   // ไม่มี key = ผู้ให้บริการใช้ไม่ได้ (ไม่แก้ค่าที่แอดมินตั้งไว้)
    const l = await seedListing({ ownerId: owner.id, title: "QA9 Assist House", type: "house", province: "nonthaburi", offers: [{ type: "sale", price: 3_500_000 }] });
    ids.push(l.id);
    await signIn(page, u.email, u.password);
    await page.goto("/assistant");
    await page.getByTestId("as-input").fill("บ้านเดี่ยวนนทบุรี");
    await page.getByTestId("as-send").click();
    const answer = page.getByTestId("as-assistant").last();
    await expect(answer).toContainText("QA9 Assist House", { timeout: 30_000 });
    await expect(answer).toContainText("02-141-5555");
    await expect(page.getByTestId("as-ref").filter({ hasText: "QA9 Assist House" })).toHaveCount(1);
    await expect(page.getByTestId("as-error")).toHaveCount(0);
    // ไม่มีเงื่อนไขที่กฎจับได้ + AI ใช้ไม่ได้ → แจ้งชัดเจน (ไม่เงียบ ไม่ตอบมั่ว)
    await page.getByTestId("as-input").fill("สวัสดี");
    await page.getByTestId("as-send").click();
    await expect(page.getByTestId("as-error")).toBeVisible({ timeout: 30_000 });
    expect(await noHorizontalScroll(page)).toBe(true);
  } finally { await deleteListings(ids); await u.cleanup(); await owner.cleanup(); }
});
