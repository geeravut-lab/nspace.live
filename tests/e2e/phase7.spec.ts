import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, signIn } from "./helpers";

test.setTimeout(240_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

async function resetAudit(sb: ReturnType<typeof adminClient>) {
  await sb.from("platform_settings").update({ audit_enabled: true, audit_off_groups: "" }).eq("id", 1);
}
const count = async (sb: ReturnType<typeof adminClient>, action: string, entityId?: string) => {
  let q = sb.from("audit_log").select("id", { count: "exact", head: true }).eq("action", action);
  if (entityId) q = q.eq("entity_id", entityId);
  return (await q).count ?? 0;
};

test("admin pages are admin-only; audit switches, group ticks, CSV and purge behave", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const plain = await createTempUser({ admin: false, roles: ["customer"] });
  const target = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await sb.from("profiles").update({ display_name: "QA7 เป้าหมาย" }).eq("id", target.id);
    await signIn(page, plain.email, plain.password);
    for (const u of ["/admin/audit", "/admin/analytics", "/admin/users", "/admin/audit/csv"]) expect((await page.goto(u))?.status(), u).toBe(404);
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);

    // หน้าจอ + a11y
    await page.goto("/admin/audit");
    await expect(page.getByTestId("audit-switches")).toBeVisible();
    await expect(page.getByTestId("audit-kind-audit")).toBeDisabled(); // กลุ่ม audit ปิดไม่ได้
    expect(await serious(page)).toEqual([]);

    // ปิดเฉพาะกลุ่ม user → ให้สิทธิ์ staff ไม่ถูกบันทึก แต่การเปลี่ยนสวิตช์ถูกบันทึก
    await resetAudit(sb);
    const switches0 = await count(sb, "audit.switches");
    await page.getByTestId("audit-kind-user").uncheck();
    await page.getByTestId("audit-save").click();
    await expect(page.getByTestId("audit-ok")).toBeVisible();
    expect((await sb.from("platform_settings").select("audit_off_groups, audit_enabled").eq("id", 1).single()).data).toMatchObject({ audit_off_groups: expect.stringContaining("user"), audit_enabled: true });
    expect(await count(sb, "audit.switches")).toBe(switches0 + 1);
    await page.waitForTimeout(31_000); // cache ตั้งค่า 30 วินาที (ใช้กับ UI; ประตูของ DB อ่านสดเสมอ)
    await page.goto("/admin/users?q=QA7");
    const row = page.locator('[data-testid="user-row"][data-name="QA7 เป้าหมาย"]');
    await row.getByTestId("user-staff").click();
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", target.id).single()).data?.roles).toContain("staff");
    expect(await count(sb, "user.staff_grant", target.id)).toBe(0); // กลุ่ม user ถูกปิด
    // เปิดกลุ่ม user กลับ → ถอนสิทธิ์ถูกบันทึก
    await page.goto("/admin/audit");
    await page.getByTestId("audit-kind-user").check();
    await page.getByTestId("audit-save").click();
    await expect(page.getByTestId("audit-ok")).toBeVisible();
    await page.goto("/admin/users?q=QA7");
    await row.getByTestId("user-staff").click();
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", target.id).single()).data?.roles).not.toContain("staff");
    await expect.poll(() => count(sb, "user.staff_revoke", target.id)).toBe(1);

    // ปิดทั้งหมด → ไม่มี event ใหม่ยกเว้นกลุ่ม audit
    await page.goto("/admin/audit");
    await page.getByTestId("audit-enabled").uncheck();
    await page.getByTestId("audit-save").click();
    await expect(page.getByTestId("audit-ok")).toBeVisible();
    expect((await sb.from("platform_settings").select("audit_enabled").eq("id", 1).single()).data?.audit_enabled).toBe(false);
    const grants = await count(sb, "user.staff_grant", target.id);
    await page.goto("/admin/users?q=QA7");
    await row.getByTestId("user-staff").click();
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", target.id).single()).data?.roles).toContain("staff");
    expect(await count(sb, "user.staff_grant", target.id)).toBe(grants);
    await resetAudit(sb);
    await page.waitForTimeout(31_000);

    // CSV ใช้ตัวกรองเดียวกัน + การส่งออกถูกบันทึก
    const exports0 = await count(sb, "audit.export");
    const res = await page.request.get("/admin/audit/csv?group=audit");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const body = await res.text();
    expect(body).toContain("audit.switches");
    expect(body).not.toContain("user.staff_revoke");
    expect(await count(sb, "audit.export")).toBe(exports0 + 1);

    // ตัวกรองหน้าจอ + cursor
    await page.goto("/admin/audit?group=audit");
    expect(await page.getByTestId("audit-row").count()).toBeGreaterThan(0);
    for (const r of await page.getByTestId("audit-row").all()) expect(await r.getAttribute("data-action")).toMatch(/^audit\./);

    // ลบบันทึกเก่า: ต้องพิมพ์ PURGE และไม่ลบของใหม่
    const before = (await sb.from("audit_log").select("id", { count: "exact", head: true })).count ?? 0;
    await expect(page.getByTestId("audit-purge")).toBeDisabled();
    await page.getByTestId("audit-purge-text").fill("PURGE");
    await page.getByTestId("audit-purge").click();
    await expect(page.getByTestId("audit-purge-msg")).toContainText("0");
    expect((await sb.from("audit_log").select("id", { count: "exact", head: true })).count).toBeGreaterThanOrEqual(before);
    expect((await sb.from("audit_purges").select("id", { count: "exact", head: true })).count).toBeGreaterThanOrEqual(1);
    // แก้/ลบแถวตรง ๆ ไม่ได้
    expect((await sb.from("audit_log").delete().eq("action", "audit.export").select("id")).error).toBeTruthy();
  } finally {
    await resetAudit(sb);
    await admin.cleanup(); await plain.cleanup(); await target.cleanup();
  }
});

test("users: suspend cuts access and restore brings it back; admins and self are protected; analytics counts activity", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const other = await createTempUser({ admin: true, roles: ["customer"] });
  const victim = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await sb.from("profiles").update({ display_name: "QA7 ผู้ถูกระงับ" }).eq("id", victim.id);
    await sb.from("profiles").update({ display_name: "QA7 แอดมินอีกคน" }).eq("id", other.id);
    const vp = await (await browser.newContext({ locale: "th-TH" })).newPage();
    await signIn(vp, victim.email, victim.password);
    await vp.goto("/account");
    await expect(vp).not.toHaveURL(/\/login/);

    // analytics: กิจกรรมของ victim ถูกนับ (active + signup)
    await expect.poll(async () => (await sb.from("product_events").select("event").eq("user_id", victim.id)).data?.map((e) => e.event).sort(), { timeout: 20_000 }).toEqual(["active", "signup"]);

    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/users?q=QA7");
    // แอดมินไม่มีปุ่มระงับ
    await expect(page.locator('[data-testid="user-row"][data-name="QA7 แอดมินอีกคน"]').getByTestId("user-suspend")).toHaveCount(0);
    const r = await sb.rpc("admin_set_suspended", { actor: admin.id, target: other.id, p_on: true, p_reason: "x" });
    expect(r.error?.message).toMatch(/cannot suspend admin/);
    expect((await sb.rpc("admin_set_suspended", { actor: admin.id, target: admin.id, p_on: true })).error?.message).toMatch(/cannot suspend self/);

    const row = page.locator('[data-testid="user-row"][data-name="QA7 ผู้ถูกระงับ"]');
    await row.getByTestId("user-reason").fill("ทดสอบระบบ");
    await row.getByTestId("user-suspend").click();
    await expect(row.getByTestId("user-suspended")).toBeVisible();
    expect((await sb.from("profiles").select("suspended_at, suspended_reason").eq("id", victim.id).single()).data?.suspended_reason).toBe("ทดสอบระบบ");
    expect(await count(sb, "user.suspend", victim.id)).toBe(1);
    // ผู้ใช้ที่ถูกระงับเข้าหน้าที่ต้องล็อกอินไม่ได้ และล็อกอินใหม่ไม่ผ่าน
    await vp.goto("/account");
    await expect(vp).toHaveURL(/\/login/);
    await vp.getByTestId("login-email").fill(victim.email);
    await vp.getByTestId("login-password").fill(victim.password);
    await vp.getByTestId("login-submit").click();
    await vp.waitForTimeout(3000);
    await expect(vp).toHaveURL(/\/login/);
    // คืนสิทธิ์
    await row.getByTestId("user-restore").click();
    await expect(row.getByTestId("user-suspended")).toHaveCount(0);
    await vp.getByTestId("login-submit").click();
    await vp.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
    expect(await count(sb, "user.restore", victim.id)).toBe(1);

    // หน้าสถิติ
    await page.goto("/admin/analytics?days=7");
    expect(Number(await page.getByTestId("an-dau").textContent())).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId("an-events")).toBeVisible();
    expect(await serious(page)).toEqual([]);
    await vp.context().close();
  } finally {
    await admin.cleanup(); await other.cleanup(); await victim.cleanup();
  }
});

test("phase 7 pages fit 390px", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    await signIn(page, admin.email, admin.password);
    for (const u of ["/admin/audit", "/admin/users", "/admin/analytics"]) {
      expect((await page.goto(u))?.status(), u).toBe(200);
      expect(await noHorizontalScroll(page), u).toBe(true);
      expect(await serious(page), u).toEqual([]);
    }
  } finally {
    await admin.cleanup();
  }
});
