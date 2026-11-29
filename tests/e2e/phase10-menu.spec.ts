import { expect, test } from "@playwright/test";
import { adminClient, createTempUser, signIn } from "./helpers";

test.setTimeout(240_000);

test("mobile More sheet: sign-out is reachable (scrolls into view inside the sheet) even with the role switcher on top", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const u = await createTempUser({ admin: false, roles: ["agent", "owner"] });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/");
    await page.getByTestId("more-button").click();
    const sheet = page.getByTestId("more-sheet");
    await expect(sheet).toBeVisible();
    const scroll = page.getByTestId("more-scroll");
    await expect(page.getByTestId("more-down")).toBeVisible();            // ยังมีเมนูด้านล่าง
    await scroll.evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await expect(page.getByTestId("more-down")).toHaveCount(0);           // ถึงท้ายแล้ว
    const out = sheet.locator('form[action="/auth/signout"] button');
    await expect(out).toBeInViewport({ ratio: 1 });                        // เห็นปุ่มออกจากระบบครบทั้งปุ่ม
    const vh = page.viewportSize()!.height;
    const b = (await out.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(vh);
  } finally { await u.cleanup(); }
});

test("desktop sidebar: shows many items on a short window, up/down hints appear and scroll, sign-out always visible", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const u = await createTempUser({ admin: false, roles: ["customer", "owner"] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: "th-TH" });
    const page = await ctx.newPage();
    await signIn(page, u.email, u.password);
    await page.goto("/");
    const nav = page.getByTestId("sidebar-nav");
    await expect(nav).toBeVisible();
    // เห็นเมนูหลายรายการ (เดิมเห็นแค่ 2) และปุ่มออกจากระบบไม่หลุดจอ
    const visible = await nav.locator("a[data-key]").evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); const n = (e.closest("nav") as HTMLElement).getBoundingClientRect(); return r.top >= n.top - 1 && r.bottom <= n.bottom + 1; }).length);
    expect(visible).toBeGreaterThanOrEqual(5);
    const out = page.locator('aside form[action="/auth/signout"] button');
    await expect(out).toBeInViewport({ ratio: 1 });
    // ตัวบอกว่ายังมีเมนูอยู่ด้านล่าง → กดแล้วเลื่อน → ตัวบอกด้านบนโผล่
    await expect(page.getByTestId("sidebar-down")).toBeVisible();
    await expect(page.getByTestId("sidebar-up")).toHaveCount(0);
    await page.getByTestId("sidebar-down").click();
    await expect.poll(() => nav.evaluate((e) => e.scrollTop)).toBeGreaterThan(20);
    await expect(page.getByTestId("sidebar-up")).toBeVisible();
    await nav.evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await expect(page.getByTestId("sidebar-down")).toHaveCount(0);
    // เปิดหน้าท้าย ๆ → เมนูที่เปิดอยู่ถูกเลื่อนให้เห็น
    await page.goto("/account");
    const active = nav.locator('a[data-active="true"]');
    await expect(active).toBeInViewport({ ratio: 1 });
    await ctx.close();
  } finally { await u.cleanup(); }
});

test("admin sees full details of an approved expert (fee, mode, commission, public page) and can edit / suspend / re-approve", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const expert = await createTempUser({ admin: false, roles: ["expert", "customer"] });
  const sb = adminClient();
  const name = `QA10 ซินแส ${Date.now() % 100000}`;
  try {
    await sb.from("profiles").update({ display_name: name }).eq("id", expert.id);
    const ins = await sb.from("experts").insert({ user_id: expert.id, headline: "ซินแสทดสอบ", bio: "ประวัติทดสอบ", specialties: ["residential"], fee_thb: 1500, mode: "both", status: "approved", commission_pct: 20, reviewed_by: admin.id, reviewed_at: new Date().toISOString() }).select("user_id");
    expect(ins.error?.message ?? "ok").toBe("ok");
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/experts");
    const item = page.locator('[data-testid="expert-item"]').filter({ hasText: name });
    await expect(item).toHaveCount(1);
    await expect(item.getByTestId("expert-facts")).toContainText("1,500");
    await expect(item.getByTestId("expert-facts")).toContainText("20%");
    await expect(item.getByTestId("expert-public-link")).toHaveAttribute("href", `/experts/${expert.id}`);
    // แก้ไข
    await item.getByTestId("expert-edit-toggle").click();
    await item.getByTestId("adm-ex-headline").fill("ซินแสทดสอบ (แก้โดยแอดมิน)");
    await item.getByTestId("adm-ex-fee").fill("2000");
    await item.getByTestId("adm-ex-commission").fill("25");
    await item.getByTestId("adm-ex-save").click();
    await expect(item.getByTestId("adm-ex-ok")).toBeVisible();
    const row = (await sb.from("experts").select("headline, fee_thb, commission_pct, status").eq("user_id", expert.id).single()).data!;
    expect(row.headline).toContain("แก้โดยแอดมิน");
    expect(Number(row.fee_thb)).toBe(2000);
    expect(Number(row.commission_pct)).toBe(25);
    expect(row.status).toBe("approved");                                    // แอดมินแก้ ไม่ย้อนกลับเป็นรอบตรวจ
    await page.goto(`/experts/${expert.id}`);
    await expect(page.getByTestId("expert-fee")).toContainText("2,000");
    // ค่าผิดช่วงถูกปฏิเสธ
    await page.goto("/admin/experts");
    const item2 = page.locator('[data-testid="expert-item"]').filter({ hasText: name });
    await item2.getByTestId("expert-edit-toggle").click();
    await item2.getByTestId("adm-ex-commission").fill("90");
    await item2.getByTestId("adm-ex-save").click();
    expect(await item2.getByTestId("adm-ex-commission").evaluate((e) => (e as HTMLInputElement).validity.valid)).toBe(false); // เกิน 60% ส่งไม่ได้
    await expect(item2.getByTestId("adm-ex-ok")).toHaveCount(0);
    expect(Number((await sb.from("experts").select("commission_pct").eq("user_id", expert.id).single()).data?.commission_pct)).toBe(25);
    // ระงับ → สถานะ rejected + ถอนบทบาท; อนุมัติใหม่ → กลับมา
    await item2.getByTestId("adm-ex-suspend").click();
    await expect.poll(async () => (await sb.from("experts").select("status").eq("user_id", expert.id).single()).data?.status).toBe("rejected");
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", expert.id).single()).data?.roles).not.toContain("expert");
    const item3 = page.locator('[data-testid="expert-item"]').filter({ hasText: name });
    await item3.getByTestId("adm-ex-approve").click();                       // ฟอร์มยังเปิดอยู่หลังรีเฟรช
    await expect.poll(async () => (await sb.from("experts").select("status").eq("user_id", expert.id).single()).data?.status).toBe("approved");
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", expert.id).single()).data?.roles).toContain("expert");
    await expect.poll(async () => (await sb.from("audit_log").select("action").eq("actor_id", admin.id).like("action", "expert.%")).data?.length).toBeGreaterThanOrEqual(3);
  } finally {
    await sb.from("experts").delete().eq("user_id", expert.id);
    await expert.cleanup(); await admin.cleanup();
  }
});
