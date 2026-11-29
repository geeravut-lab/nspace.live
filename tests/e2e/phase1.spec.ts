import { expect, test } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { adminClient, anonClient, createTempUser, isLocal, signIn, userClient } from "./helpers";

test.setTimeout(120_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";

// ───────────────────────── ล็อกอิน: Google / มือถือ ─────────────────────────
test("Google sign-in starts server-side with a first-party PKCE cookie (no JS needed)", async ({ request }) => {
  const r = await request.get("/auth/google?next=/account", { maxRedirects: 0 });
  expect(r.status()).toBe(303);
  const loc = r.headers()["location"];
  expect(loc).toContain("/auth/v1/authorize");
  expect(loc).toContain("provider=google");
  expect(decodeURIComponent(loc)).toContain("/auth/callback?next=%2Faccount");
  expect(r.headers()["set-cookie"]).toContain("code-verifier");
  expect(r.headers()["cache-control"]).toContain("no-store");
});

test("login page: Google & LINE are plain links, in-app browsers get guidance", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/13.4.0" });
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.getByTestId("in-app-notice")).toBeVisible();
  await expect(page.getByTestId("google-login")).toHaveAttribute("href", /\/auth\/google/);
  await expect(page.getByTestId("line-login")).toHaveAttribute("href", /\/sso\/authorize\?app=nspace&return=https%3A%2F%2Fnspace\.live%2Fsso%2Fcallback$/);
  await ctx.close();
  const normal = await browser.newPage({ baseURL });
  await normal.goto("/login");
  await expect(normal.getByTestId("in-app-notice")).toHaveCount(0);
  await normal.close();
});

test("callback failures return to login with a readable message and a reason code", async ({ page }) => {
  await page.goto("/auth/callback?code=bogus-code-123");
  await page.waitForURL(/\/login\?error=/);
  await expect(page.getByTestId("login-error")).toContainText(/เบราว์เซอร์|เข้าสู่ระบบไม่สำเร็จ/);
  await expect(page.getByTestId("login-error")).toContainText(/รหัสสาเหตุ: \w+/);
  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/reason=no_code/);
  await page.goto("/auth/callback?code=x&next=//evil.com");
  await expect(page).toHaveURL(/\/login/);
});

test("mobile header shows a sign-in pill when signed out and an account chip when signed in", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/");
  await expect(page.getByTestId("header-login")).toBeVisible();
  const u = await createTempUser({ admin: false });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/");
    await expect(page.getByTestId("header-account")).toBeVisible();
    await expect(page.getByTestId("header-login")).toHaveCount(0);
  } finally {
    await u.cleanup();
  }
});

// ───────────────────────── สมัคร → เลือกบทบาท → ยอมรับ PDPA ─────────────────────────
test("new email sign-up is sent to /welcome, must accept terms, then lands on home with roles + consent saved", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const email = `qa+signup${Date.now()}@nspace.live`;
  const password = `Qa!${crypto.randomUUID()}`;
  const sb = adminClient();
  try {
    await page.goto("/login?mode=signup");
    await page.getByTestId("login-email").fill(email);
    await page.getByTestId("login-password").fill("short");
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toContainText("8 ตัวอักษร");
    await page.getByTestId("login-password").fill(password);
    await page.getByTestId("login-submit").click();
    await page.waitForURL("**/welcome**", { timeout: 30_000 });

    await page.getByTestId("welcome-submit").click();
    await expect(page.getByTestId("welcome-error")).toContainText("อย่างน้อยหนึ่งบทบาท");
    await page.getByTestId("role-owner").click();
    await page.getByTestId("welcome-submit").click();
    await expect(page.getByTestId("welcome-error")).toContainText("ยอมรับข้อกำหนด");
    await page.getByTestId("role-customer").click();
    await page.getByTestId("consent-terms").check();
    await page.getByTestId("welcome-submit").click();
    await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });

    const { data: au } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
    const id = au.users.find((x) => x.email === email)!.id;
    const prof = await sb.from("profiles").select("roles, active_role").eq("id", id).single();
    expect(prof.data?.roles).toEqual(["customer", "owner"]);
    const cons = await sb.from("consents").select("purpose, granted").eq("user_id", id);
    expect(cons.data?.map((c) => c.purpose).sort()).toEqual(["privacy", "terms"]);

    // กลับมาเปิดหน้าอื่นได้ปกติ ไม่ถูกพาไป /welcome อีก
    await page.goto("/account");
    await expect(page.getByTestId("account-email")).toHaveText(email);
    await page.goto("/welcome");
    await page.waitForURL((u) => u.pathname === "/");
  } finally {
    const { data: au } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
    const u = au.users.find((x) => x.email === email);
    if (u) await sb.auth.admin.deleteUser(u.id);
  }
});

test("a user without a role is redirected to /welcome from any page", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const u = await createTempUser({ admin: false, roles: null });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/search");
    await page.waitForURL("**/welcome**");
    await page.goto("/terms");
    await expect(page).toHaveURL(/\/terms/); // หน้าข้อกำหนดเปิดได้โดยไม่ต้องเลือกบทบาท
    await expect(page.locator("h1")).toContainText("ข้อกำหนด");
  } finally {
    await u.cleanup();
  }
});

// ───────────────────────── ความปลอดภัยของบทบาท (ยิงตรงด้วย publishable key) ─────────────────────────
test("users cannot change their own roles or touch protected tables with the anon key", async ({}, info) => {
  test.skip(desktopOnly(info));
  const first = await createTempUser({ admin: false, roles: null });
  const held = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const sb = await userClient(first.email, first.password);

    // update ตรงที่คอลัมน์ roles ถูกปฏิเสธ (column privilege)
    for (const patch of [{ roles: ["owner"] }, { roles: ["admin"] }, { active_role: "owner" }]) {
      const r = await sb.from("profiles").update(patch).eq("id", first.id).select("id");
      expect(r.error, JSON.stringify(patch)).toBeTruthy();
    }
    const unchanged = await adminClient().from("profiles").select("roles").eq("id", first.id).single();
    expect(unchanged.data?.roles).toEqual([]);

    // RPC: บทบาทต้องห้าม/ว่าง/ปนกับต้องห้าม ถูกปฏิเสธ
    for (const roles of [["agent"], ["staff"], ["admin"], [], ["customer", "agent"]]) {
      expect((await sb.rpc("set_my_roles", { p_roles: roles })).error, JSON.stringify(roles)).toBeTruthy();
    }
    expect((await sb.rpc("add_my_role", { p_role: "customer" })).error).toBeTruthy(); // ยังไม่ได้เลือกครั้งแรก
    // เลือกถูกต้องครั้งเดียว
    expect((await sb.rpc("set_my_roles", { p_roles: ["customer"] })).error).toBeNull();
    const again = await sb.rpc("set_my_roles", { p_roles: ["owner"] });
    expect(again.error?.message).toMatch(/already set/);
    // เพิ่มบทบาทที่เลือกเองได้ ได้; เพิ่ม agent/staff/admin ไม่ได้; สลับไปบทบาทที่ไม่มี ไม่ได้
    expect((await sb.rpc("add_my_role", { p_role: "owner" })).error).toBeNull();
    for (const r of ["agent", "expert", "staff", "admin"]) expect((await sb.rpc("add_my_role", { p_role: r })).error, r).toBeTruthy();
    expect((await sb.rpc("add_my_role", { p_role: "investor" })).error).toBeNull(); // ผู้ลงทุนเลือกเองได้
    expect((await sb.rpc("switch_my_active_role", { p_role: "owner" })).error).toBeNull();
    expect((await sb.rpc("switch_my_active_role", { p_role: "agent" })).error).toBeTruthy();
    const final = await adminClient().from("profiles").select("roles, active_role").eq("id", first.id).single();
    expect(final.data).toEqual({ roles: ["customer", "owner", "investor"], active_role: "owner" });

    // ตารางที่ต้องเป็นของ service role เท่านั้น
    expect((await sb.from("admins").select("user_id")).error).toBeTruthy();
    expect((await sb.from("admins").insert({ user_id: first.id })).error).toBeTruthy();
    expect((await sb.from("audit_log").select("id")).error).toBeTruthy();
    expect((await sb.from("platform_settings").select("id")).error).toBeTruthy();
    expect((await sb.from("aivora_links").select("user_id")).error).toBeTruthy();
    expect((await sb.from("consents").insert({ user_id: first.id, purpose: "terms", version: "x", granted: true })).error).toBeTruthy();
    expect((await sb.rpc("grant_admin", { actor: first.id, target: first.id })).error).toBeTruthy();
    expect((await sb.rpc("user_id_by_email", { p_email: held.email })).error).toBeTruthy();
    // เห็นเฉพาะโปรไฟล์ตัวเอง
    const mine = await sb.from("profiles").select("id");
    expect(mine.data?.map((p) => p.id)).toEqual([first.id]);
    // ความยินยอม: บันทึกได้ผ่าน RPC แต่ถอน terms/privacy ไม่ได้
    expect((await sb.rpc("record_consent", { p_purpose: "marketing", p_version: "v1", p_granted: true })).error).toBeNull();
    expect((await sb.rpc("record_consent", { p_purpose: "terms", p_version: "v1", p_granted: false })).error).toBeTruthy();
    expect((await sb.rpc("record_consent", { p_purpose: "bogus", p_version: "v1", p_granted: true })).error).toBeTruthy();
    // ไม่ล็อกอิน (anon) ทำอะไรไม่ได้เลย
    const anon = anonClient();
    expect((await anon.from("profiles").select("id")).data ?? []).toEqual([]);
    expect((await anon.rpc("set_my_roles", { p_roles: ["owner"] })).error).toBeTruthy();
  } finally {
    await first.cleanup();
    await held.cleanup();
  }
});

// ───────────────────────── รหัสผ่าน ─────────────────────────
test("change password: wrong current is rejected, success signs out other devices, old password stops working", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const u = await createTempUser({ admin: false });
  try {
    const other = await userClient(u.email, u.password); // "เครื่องอื่น"
    await signIn(page, u.email, u.password);
    await page.goto("/account");
    await page.getByRole("link", { name: /เปลี่ยนรหัสผ่าน/ }).click();
    await page.waitForURL("**/account/password");

    await page.getByTestId("pw-current").fill("wrong-password-1");
    await page.getByTestId("pw-new").fill("Brand-new-pass-77");
    await page.getByTestId("pw-confirm").fill("Brand-new-pass-77");
    await page.getByTestId("pw-submit").click();
    await expect(page.getByTestId("pw-error")).toContainText("รหัสผ่านปัจจุบันไม่ถูกต้อง", { timeout: 20_000 });

    await page.getByTestId("pw-current").fill(u.password);
    await page.getByTestId("pw-confirm").fill("mismatch-password-1");
    await page.getByTestId("pw-submit").click();
    await expect(page.getByTestId("pw-error")).toContainText("ไม่ตรงกัน");

    await page.getByTestId("pw-confirm").fill("Brand-new-pass-77");
    await page.getByTestId("pw-submit").click();
    await expect(page.getByTestId("pw-done")).toBeVisible({ timeout: 20_000 });

    // รหัสเก่าใช้ไม่ได้ รหัสใหม่ใช้ได้
    const old = anonClient();
    expect((await old.auth.signInWithPassword({ email: u.email, password: u.password })).error).toBeTruthy();
    expect((await anonClient().auth.signInWithPassword({ email: u.email, password: "Brand-new-pass-77" })).error).toBeNull();
    // "เครื่องอื่น" ถูกออกจากระบบ (refresh ไม่ได้) แต่เครื่องนี้ยังอยู่
    expect((await other.auth.refreshSession()).error).toBeTruthy();
    await page.waitForTimeout(2000);
    await page.goto("/account");
    await expect(page.getByTestId("account-email")).toHaveText(u.email);
    // ถูกบันทึก audit โดยไม่มีรหัสผ่าน
    const a = await adminClient().from("audit_log").select("detail").eq("action", "auth.password_change").eq("actor_id", u.id);
    expect(a.data?.length).toBe(1);
    expect(JSON.stringify(a.data)).not.toContain("Brand-new");
  } finally {
    await u.cleanup();
  }
});

test("forgot-password page responds the same for unknown emails; reset page without a session explains", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  await page.goto("/login");
  await page.getByRole("link", { name: "ลืมรหัสผ่าน?" }).click();
  await page.waitForURL("**/forgot-password");
  await page.getByTestId("forgot-email").fill("not-an-email");
  await page.getByTestId("forgot-submit").click();
  await expect(page.getByTestId("forgot-error")).toContainText("รูปแบบอีเมล");
  await page.goto("/reset-password");
  await expect(page.getByTestId("reset-nosession")).toBeVisible();
});

// ───────────────────────── โปรไฟล์ / บทบาท / PDPA / ลบบัญชี ─────────────────────────
test("account: edit name, switch & add role, consents, data export, delete account", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/account");
    await page.getByTestId("profile-name").fill("คุณ ทดสอบ");
    await page.getByTestId("profile-save").click();
    await expect(page.getByRole("status").filter({ hasText: "บันทึกแล้ว" })).toBeVisible({ timeout: 20_000 });
    expect((await sb.from("profiles").select("display_name").eq("id", u.id).single()).data?.display_name).toBe("คุณ ทดสอบ");

    await page.getByTestId("add-owner").click();
    await expect(page.getByTestId("switch-owner")).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("switch-owner").click();
    await expect(page.getByTestId("switch-owner")).toHaveAttribute("aria-checked", "true", { timeout: 20_000 });
    expect((await sb.from("profiles").select("roles, active_role").eq("id", u.id).single()).data).toEqual({ roles: ["customer", "owner"], active_role: "owner" });

    await page.goto("/account/privacy");
    const sw = page.getByTestId("consent-switch-marketing");
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true", { timeout: 20_000 });
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false", { timeout: 20_000 });
    const hist = await sb.from("consents").select("granted").eq("user_id", u.id).eq("purpose", "marketing").order("at");
    expect(hist.data?.map((h) => h.granted)).toEqual([true, false]); // ประวัติต่อท้ายเสมอ ไม่แก้ทับ

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-data").click()]);
    const text = await (await import("node:fs/promises")).readFile((await download.path())!, "utf8");
    const data = JSON.parse(text);
    expect(data.account.id).toBe(u.id);
    expect(data.profile.roles).toEqual(["customer", "owner"]);
    expect(data.consents.length).toBe(2);

    // ลบบัญชี: ต้องพิมพ์ DELETE
    await expect(page.getByTestId("delete-account")).toBeDisabled();
    await page.getByTestId("delete-confirm").fill("DELETE");
    await page.getByTestId("delete-account").click();
    await page.waitForURL((x) => x.pathname === "/", { timeout: 30_000 });
    const gone = await sb.auth.admin.getUserById(u.id);
    expect(gone.data.user).toBeNull();
    expect((await sb.from("profiles").select("id").eq("id", u.id)).data).toEqual([]);
    const logged = await sb.from("audit_log").select("action").eq("actor_id", u.id).eq("action", "auth.account_delete");
    expect(logged.data?.length).toBe(1); // audit อยู่ต่อ (ไม่มี FK)
  } finally {
    await u.cleanup();
  }
});

// ───────────────────────── แอดมิน: ให้/ถอนสิทธิ์ ─────────────────────────
test("admins page: grant by email, revoke, and protections (self, owner, last admin) hold", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const a = await createTempUser({ admin: true });
  const b = await createTempUser({ admin: false });
  const sb = adminClient();
  const before = (await sb.from("platform_settings").select("owner_emails").eq("id", 1).single()).data?.owner_emails ?? [];
  try {
    await signIn(page, a.email, a.password);
    await page.goto("/admin/admins");
    await expect(page.getByTestId("admin-list")).toContainText(a.email);

    await page.getByTestId("admin-add-email").fill("nobody-" + Date.now() + "@nspace.live");
    await page.getByTestId("admin-add").click();
    await expect(page.getByTestId("admin-error")).toContainText("ไม่พบผู้ใช้", { timeout: 20_000 });

    await page.getByTestId("admin-add-email").fill(b.email);
    await page.getByTestId("admin-add").click();
    await expect(page.getByTestId("admin-list")).toContainText(b.email, { timeout: 20_000 });
    expect((await sb.from("admins").select("user_id").eq("user_id", b.id)).data?.length).toBe(1);

    // ป้องกัน: ตัวเอง / เจ้าของระบบ / แอดมินคนสุดท้าย (ที่ฐานข้อมูล)
    expect((await sb.rpc("revoke_admin", { actor: a.id, target: a.id })).error?.message).toMatch(/self/);
    await sb.from("platform_settings").update({ owner_emails: [...before, b.email.toLowerCase()] }).eq("id", 1).select("id");
    expect((await sb.rpc("revoke_admin", { actor: a.id, target: b.id })).error?.message).toMatch(/owner account is protected/);
    await sb.from("platform_settings").update({ owner_emails: before }).eq("id", 1).select("id");

    await page.reload();
    await page.getByTestId(`revoke-${b.email}`).click();
    await expect(page.getByTestId("admin-list")).not.toContainText(b.email, { timeout: 20_000 });
    expect((await sb.from("admins").select("user_id").eq("user_id", b.id)).data).toEqual([]);
    // คนที่ไม่ใช่แอดมินเรียก RPC ไม่ได้ และ server action ปฏิเสธ
    const bClient = await userClient(b.email, b.password);
    expect((await bClient.rpc("revoke_admin", { actor: a.id, target: a.id })).error).toBeTruthy();
    const acts = await sb.from("audit_log").select("action").in("action", ["admin.grant", "admin.revoke"]).eq("actor_id", a.id);
    expect(acts.data?.map((x) => x.action).sort()).toEqual(["admin.grant", "admin.revoke"]);
  } finally {
    await sb.from("platform_settings").update({ owner_emails: before }).eq("id", 1).select("id");
    await a.cleanup();
    await b.cleanup();
  }
});

// ───────────────────────── Aivora SSO ─────────────────────────
test("SSO exchange rejects bad input and unknown tickets (production hub)", async ({ request }, info) => {
  test.skip(desktopOnly(info));
  expect((await request.post("/api/sso/exchange", { data: {} })).status()).toBe(400);
  expect((await request.post("/api/sso/exchange", { data: { ticket: "short" } })).status()).toBe(400);
  expect((await request.post("/api/sso/exchange", { data: { ticket: "x".repeat(3000) } })).status()).toBe(400);
  const cross = await request.post("/api/sso/exchange", { data: { ticket: "validshapeticket123" }, headers: { Origin: "https://evil.example" } });
  expect(cross.status()).toBe(403);
  if (!isLocal()) {
    const real = await request.post("/api/sso/exchange", { data: { ticket: "definitely-not-a-real-ticket-0000" } });
    expect([401, 502]).toContain(real.status()); // 401 = hub ปฏิเสธ; 502 = hub ติดต่อไม่ได้ (ไม่ใช่ 200 แน่นอน)
    expect(JSON.stringify(await real.json())).not.toMatch(/access_token|service|secret/i);
  }
});

test.describe("SSO full flow against a fake Aivora hub (local server only)", () => {
  let hub: Server;
  const tickets = new Map<string, unknown>();
  let hubUp = false;

  test.beforeAll(async () => {
    if (!isLocal()) return;
    hub = createServer((req, res) => {
      if (req.method === "POST" && req.url === "/api/public/sso/exchange") {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          const { ticket } = JSON.parse(body || "{}");
          const payload = tickets.get(ticket);
          tickets.delete(ticket); // ใช้ได้ครั้งเดียว
          res.setHeader("Content-Type", "application/json");
          if (!payload) { res.statusCode = 401; return res.end(JSON.stringify({ error: "invalid_ticket" })); }
          res.end(JSON.stringify(payload));
        });
      } else { res.statusCode = 404; res.end(); }
    });
    await new Promise<void>((r) => hub.listen(4455, "127.0.0.1", r));
    hubUp = true;
  });
  test.afterAll(async () => { if (hubUp) await new Promise((r) => hub.close(r)); });

  const mk = (id: string, over: Record<string, unknown> = {}) => ({
    user: { id, display_name: null, avatar_url: null, email: null, roles: ["admin", "owner"], ...over },
    app_slug: "nspace",
    firebase: null,
  });

  test("new LINE user (no email): session is issued, profile created, role picker shown, hub roles ignored", async ({ page }, info) => {
    test.skip(!isLocal() || desktopOnly(info), "needs the local server pointed at the fake hub");
    const id = `U${Date.now()}test`;
    tickets.set("ticket-new-user-0001", mk(id));
    const sb = adminClient();
    const logs: string[] = [];
    page.on("console", (m) => m.type() === "info" && logs.push(m.text()));
    try {
      await page.goto("/sso/callback?sso_ticket=ticket-new-user-0001");
      await page.waitForURL("**/welcome**", { timeout: 30_000 });
      expect(logs.filter((l) => l.startsWith("[sso]")).length).toBeGreaterThanOrEqual(6);
      expect(page.url()).not.toContain("sso_ticket");

      const link = await sb.from("aivora_links").select("user_id").eq("aivora_user_id", id).single();
      const u = await sb.auth.admin.getUserById(link.data!.user_id);
      expect(u.data.user?.app_metadata.aivora_user_id).toBe(id);
      expect(u.data.user?.email).toMatch(/^aivora\+[0-9a-f]{32}@nspace\.live$/);
      // regression: หลัง SSO สำเร็จ admin client ต้องยังเป็น service_role (เขียน audit ได้) ไม่ใช่ผู้ใช้ที่เพิ่งล็อกอิน
      const signUp = await sb.from("audit_log").select("detail").eq("actor_id", u.data.user!.id).eq("action", "auth.sign_up");
      expect(signUp.data?.length).toBe(1);
      expect(signUp.data?.[0].detail).toEqual({ provider: "aivora" });
      expect((await sb.from("profiles").select("roles").eq("id", u.data.user!.id).single()).data?.roles).toEqual([]);
      expect((await sb.from("admins").select("user_id").eq("user_id", u.data.user!.id)).data).toEqual([]);

      // เลือกบทบาทแล้วเข้าหน้าแรก; บัญชี SSO ไม่มีเมนูเปลี่ยนรหัสผ่าน
      await page.getByTestId("role-customer").click();
      await page.getByTestId("consent-terms").check();
      await page.getByTestId("welcome-submit").click();
      await page.waitForURL((x) => x.pathname === "/");
      await page.goto("/account");
      await expect(page.getByTestId("account-method")).toHaveText("LINE (Aivora)");
      await expect(page.getByRole("link", { name: /เปลี่ยนรหัสผ่าน/ })).toHaveCount(0);
      await page.goto("/admin");
      expect((await page.goto("/admin"))?.status()).toBe(404);

      // เข้าซ้ำด้วยตั๋วใหม่ = บัญชีเดิม (ไม่สร้างซ้ำ) และไม่ถูกถามเลือกบทบาทอีก
      tickets.set("ticket-returning-0002", mk(id, { display_name: "ชื่อใหม่จาก hub" }));
      await page.context().clearCookies();
      await page.goto("/sso/callback?sso_ticket=ticket-returning-0002");
      await page.waitForURL((x) => x.pathname === "/", { timeout: 30_000 });
      expect((await sb.from("aivora_links").select("user_id").eq("aivora_user_id", id)).data?.length).toBe(1);
      const prof = await sb.from("profiles").select("display_name").eq("id", u.data.user!.id).single();
      expect(prof.data?.display_name).toBe("ชื่อใหม่จาก hub"); // เติมเฉพาะช่องที่ว่าง
      await sb.auth.admin.deleteUser(u.data.user!.id);
    } finally {
      const l = await sb.from("aivora_links").select("user_id").eq("aivora_user_id", id).maybeSingle();
      if (l.data) await sb.auth.admin.deleteUser(l.data.user_id);
    }
  });

  test("an existing native account with the same email is NOT taken over", async ({ page }, info) => {
    test.skip(!isLocal() || desktopOnly(info));
    const victim = await createTempUser({ admin: false });
    const id = `Uattack${Date.now()}`;
    tickets.set("ticket-takeover-0003", mk(id, { email: victim.email, display_name: "Attacker" }));
    const sb = adminClient();
    try {
      await page.goto("/sso/callback?sso_ticket=ticket-takeover-0003");
      await page.waitForURL("**/welcome**", { timeout: 30_000 });
      const link = await sb.from("aivora_links").select("user_id").eq("aivora_user_id", id).single();
      expect(link.data!.user_id).not.toBe(victim.id);
      await page.goto("/account");
      await expect(page.getByTestId("account-method")).toHaveText("LINE (Aivora)");
      // บัญชีเหยื่อยังเข้าด้วยรหัสผ่านของตัวเองได้ และไม่ถูกแตะ
      expect((await anonClient().auth.signInWithPassword({ email: victim.email, password: victim.password })).error).toBeNull();
      const l = await sb.from("aivora_links").select("user_id").eq("aivora_user_id", id).maybeSingle();
      if (l.data) await sb.auth.admin.deleteUser(l.data.user_id);
    } finally {
      await victim.cleanup();
    }
  });

  test("ticket is single-use, wrong app_slug is refused, bad payload is refused", async ({ page, request }, info) => {
    test.skip(!isLocal() || desktopOnly(info));
    tickets.set("ticket-wrong-slug-0004", { ...mk("Uslug1"), app_slug: "someone-else" });
    expect((await request.post("/api/sso/exchange", { data: { ticket: "ticket-wrong-slug-0004" } })).status()).toBe(403);
    tickets.set("ticket-bad-shape-0005", { user: { id: "" }, app_slug: "nspace" });
    expect((await request.post("/api/sso/exchange", { data: { ticket: "ticket-bad-shape-0005" } })).status()).toBe(502);
    expect((await request.post("/api/sso/exchange", { data: { ticket: "ticket-never-issued-0006" } })).status()).toBe(401);

    // หน้า callback: ไม่มีตั๋ว / ตั๋วใช้แล้ว → ข้อความจริง + ปุ่มกลับ ไม่หมุนค้าง
    await page.goto("/sso/callback");
    await expect(page.getByTestId("sso-error")).toContainText("ไม่พบตั๋ว");
    await page.goto("/sso/callback?sso_ticket=ticket-never-issued-0006");
    await expect(page.getByTestId("sso-error")).toContainText("ตั๋วเข้าสู่ระบบไม่ถูกต้อง");
    await expect(page.getByRole("link", { name: "กลับไปหน้าเข้าสู่ระบบ" })).toBeVisible();
    expect(page.url()).not.toContain("sso_ticket");
  });
});
