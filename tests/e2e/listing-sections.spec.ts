import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
const SHOWN = { facing_deg: 180, facing_source: "door", year_built: 2022, land_shape: "square", fs_flags: ["BACK_SUPPORT", "FRONT_OPEN_MINGTANG"] };

test("compass check and the facing fact use wording that fits each property type (house, condo, warehouse, land)", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const want: [string, string, string][] = [["house", "หน้าบ้าน", "ทิศหน้าบ้าน"], ["condo", "หน้าห้อง", "ทิศหน้าห้อง"], ["warehouse", "โกดัง", "ทิศด้านหน้าโกดัง"], ["land", "ที่ดิน", "ทิศด้านหน้าที่ดิน"]];
    for (const [type] of want) ids.push((await seedListing({ ownerId: owner.id, title: `QA sections ${type}`, type, extra: SHOWN })).id);
    const slugs = (await adminClient().from("listings").select("id, slug").in("id", ids)).data!;
    for (const [i, [type, word, fact]] of want.entries()) {
      const slug = slugs.find((s) => s.id === ids[i])!.slug;
      await page.goto(`/p/${slug}`);
      const fc = page.getByTestId("facing-check");
      await expect(fc, type).toBeVisible();
      await expect(fc.locator("h2"), type).toContainText(word);
      await expect(page.getByTestId("facts").getByText(fact, { exact: false }).first(), `${type} fact`).toBeVisible();
      if (type !== "house") { await expect(fc.locator("h2")).not.toContainText("หน้าบ้าน"); await expect(page.getByTestId("facts")).not.toContainText("ทิศหน้าบ้าน"); }
      await expect(fc.getByTestId("fc-listed")).toContainText("180°");
    }
    expect(await noHorizontalScroll(page)).toBe(true);
    const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  } finally { await deleteListings(ids); await owner.cleanup(); }
});

test("owner switches the four sections off in the editor; visitors lose them (page, report URL, AI action) while the owner keeps access", async ({ page, browser }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const visitor = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA sections toggle", type: "house", extra: SHOWN });
    ids.push(l.id);
    const view = async (slug: string, who?: { email: string; password: string }) => {
      const ctx = await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 900 } });
      const p = await ctx.newPage();
      if (who) await signIn(p, who.email, who.password);
      await p.goto(`/p/${slug}`);
      return p;
    };

    // เริ่มต้น = แสดงทั้งหมด (ทรัพย์เดิมไม่เปลี่ยน)
    let vp = await view(l.slug, visitor);
    await expect(vp.getByTestId("fs-panel")).toBeVisible();
    await expect(vp.getByTestId("facing-check")).toBeVisible();
    const aiShown = await vp.getByTestId("ai-analysis").count();         // แสดงเมื่อแอดมินเปิดฟีเจอร์ AI ทั้งระบบ
    await vp.context().close();

    // เจ้าของปิดทั้ง 4 ส่วนในฟอร์ม (ขั้น "รายละเอียด") → บันทึกอัตโนมัติ
    await signIn(page, owner.email, owner.password);
    await page.goto(`/owner/${l.id}/edit`);
    await page.getByTestId("step-3").click();
    const box = page.getByTestId("section-toggles");
    await expect(box).toBeVisible();
    for (const k of ["show_fengshui", "show_compass", "show_ai_analysis", "show_avatar"]) {
      await expect(box.getByTestId(`f-${k}`)).toBeChecked();
      await box.getByTestId(`f-${k}`).uncheck();
    }
    await expect(page.getByTestId("save-state")).toContainText("บันทึกอัตโนมัติแล้ว", { timeout: 30_000 });
    await expect.poll(async () => (await sb.from("listings").select("show_fengshui, show_compass, show_ai_analysis, show_avatar").eq("id", l.id).single()).data, { timeout: 20_000 })
      .toEqual({ show_fengshui: false, show_compass: false, show_ai_analysis: false, show_avatar: false });
    expect(await page.getByTestId("step-details").count()).toBe(1);

    // ผู้เข้าชม: ไม่เห็นส่วนที่ปิด · หน้ารายงานเต็ม 404
    vp = await view(l.slug, visitor);
    for (const id of ["fs-panel", "facing-check", "ai-analysis", "avatar-panel"]) await expect(vp.getByTestId(id), id).toHaveCount(0);
    expect((await vp.goto(`/p/${l.slug}/fengshui`))?.status()).toBe(404);
    await vp.context().close();
    // ผู้เยี่ยมชมไม่ล็อกอินก็เช่นกัน
    const gp = await view(l.slug);
    await expect(gp.getByTestId("fs-panel")).toHaveCount(0);
    expect((await gp.goto(`/p/${l.slug}/fengshui`))?.status()).toBe(404);
    await gp.context().close();
    // เจ้าของเปิดดูรายงานของตัวเองได้
    expect((await page.goto(`/p/${l.slug}/fengshui`))?.status()).toBe(200);

    // บังคับที่ server: เปิดหน้าตอนยังเปิดอยู่ → เจ้าของปิด → ผู้ใช้ที่ถือหน้าเก่ากดขอ AI ก็ถูกปฏิเสธ
    if (aiShown) {
      await sb.from("listings").update({ show_ai_analysis: true }).eq("id", l.id);
      const sp = await view(l.slug, visitor);
      await expect(sp.getByTestId("ai-run")).toBeVisible();
      await sb.from("listings").update({ show_ai_analysis: false }).eq("id", l.id);
      await sp.getByTestId("ai-run").click();
      await expect(sp.getByTestId("ai-error")).toContainText("เจ้าของทรัพย์ปิดส่วนนี้ไว้", { timeout: 20_000 });
      await sp.context().close();
    }

    // เปิดคืน → กลับมาแสดง
    await sb.from("listings").update({ show_fengshui: true, show_compass: true }).eq("id", l.id);
    vp = await view(l.slug, visitor);
    await expect(vp.getByTestId("fs-panel")).toBeVisible();
    await expect(vp.getByTestId("facing-check")).toBeVisible();
    await vp.context().close();
  } finally { await deleteListings(ids); await owner.cleanup(); await visitor.cleanup(); }
});
