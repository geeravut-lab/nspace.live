import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { adminClient, createTempUser, deleteListings, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);

/** คีย์เมนูที่ผู้ใช้เห็นจริง (เดสก์ท็อป = sidebar, มือถือ = แผ่น "เพิ่มเติม") */
async function menuKeys(page: Page, info: TestInfo): Promise<string[]> {
  const mobile = info.project.name === "mobile";
  if (mobile) await page.getByTestId("more-button").click();
  const root = mobile ? page.getByTestId("more-sheet") : page.getByTestId("sidebar-nav");
  await expect(root.locator("a[data-key]").first()).toBeVisible();
  const keys = await root.locator("a[data-key]").evaluateAll((els) => els.map((e) => e.getAttribute("data-key") ?? ""));
  if (mobile) { await page.keyboard.press("Escape"); await expect(page.getByTestId("more-sheet")).toBeHidden(); }
  return keys;
}

const FOR_BUYERS = ["offers"];
const FOR_LISTERS = ["owner", "owner-new", "owner-leads", "owner-reverse", "owner-stats", "owner-income"];

test("welcome: investor is a separate self-selectable role (3 choices); agent/expert cannot be chosen", async ({ page }) => {
  const u = await createTempUser({ admin: false, roles: null });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/welcome");
    await expect(page.getByTestId("role-customer")).toBeVisible();
    await expect(page.getByTestId("role-owner")).toBeVisible();
    await expect(page.getByTestId("role-investor")).toBeVisible();
    await expect(page.getByTestId("role-expert")).toHaveCount(0);
    await expect(page.getByTestId("role-agent")).toHaveCount(0);
    await page.getByTestId("role-investor").click();
    await page.getByTestId("consent-terms").check();
    await page.getByRole("button", { name: /เริ่มใช้งาน|Get started/ }).click();
    await page.waitForURL((x) => !x.pathname.startsWith("/welcome"), { timeout: 20_000 });
    const p = (await adminClient().from("profiles").select("roles, active_role").eq("id", u.id).single()).data!;
    expect(p.roles).toEqual(["investor"]);
    expect(p.active_role).toBe("investor");
  } finally { await u.cleanup(); }
});

test("menu follows the active role (buyer / investor / owner / agent / expert) and guests see no role-only items", async ({ page, browser }, info) => {
  const mk = (roles: string[]) => createTempUser({ admin: false, roles });
  const users = { customer: await mk(["customer"]), investor: await mk(["investor"]), owner: await mk(["owner"]), agent: await mk(["agent"]), expert: await mk(["expert"]) };
  try {
    // ผู้เยี่ยมชม
    await page.goto("/");
    const guest = await menuKeys(page, info);
    for (const k of [...FOR_BUYERS, ...FOR_LISTERS, "expert-me", "viewings", "contracts"]) expect(guest, `guest sees ${k}`).not.toContain(k);

    for (const [role, u] of Object.entries(users)) {
      const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, locale: "th-TH" });
      const pg = await ctx.newPage();
      await signIn(pg, u.email, u.password);
      await pg.goto("/");
      const keys = await menuKeys(pg, info);
      const has = (k: string) => keys.includes(k);
      for (const k of ["home", "search", "messages", "notifications", "payments", "account", "verify"]) expect(has(k), `${role} sees ${k}`).toBe(true);
      expect(FOR_BUYERS.every(has), `${role}: buyer items`).toBe(role === "customer" || role === "investor");
      expect(FOR_LISTERS.every(has), `${role}: lister items`).toBe(role === "owner" || role === "agent");
      expect(FOR_LISTERS.some(has) && !(role === "owner" || role === "agent"), `${role}: no lister items`).toBe(false);
      expect(has("expert-me"), `${role}: expert menu`).toBe(role === "expert");
      expect(has("contracts"), `${role}: contracts`).toBe(role !== "expert");
      await ctx.close();
    }
  } finally { for (const u of Object.values(users)) await u.cleanup(); }
});

test("role switcher in the menu changes the active role and the menu; single-role users do not see it", async ({ page }, info) => {
  const multi = await createTempUser({ admin: false, roles: ["customer", "owner"] });
  const single = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await sb.from("profiles").update({ active_role: "customer" }).eq("id", multi.id);
    await signIn(page, multi.email, multi.password);
    await page.goto("/");
    const mobile = info.project.name === "mobile";
    const prefix = mobile ? "role-switcher-m" : "role-switcher";
    if (mobile) await page.getByTestId("more-button").click();
    await expect(page.getByTestId(`${prefix}-customer`)).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId(`${prefix}-owner`)).toHaveAttribute("aria-checked", "false");
    await page.getByTestId(`${prefix}-owner`).click();
    await expect(page.getByTestId(`${prefix}-owner`)).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => (await sb.from("profiles").select("active_role").eq("id", multi.id).single()).data?.active_role).toBe("owner");
    const root = mobile ? page.getByTestId("more-sheet") : page.getByTestId("sidebar-nav");
    await expect(root.locator('a[data-key="owner-leads"]')).toHaveCount(1);
    await expect(root.locator('a[data-key="offers"]')).toHaveCount(0);
    // สลับกลับ
    await page.getByTestId(`${prefix}-customer`).click();
    await expect(root.locator('a[data-key="offers"]')).toHaveCount(1);
    await expect(root.locator('a[data-key="owner-leads"]')).toHaveCount(0);

    // ผู้ใช้บทบาทเดียว: ไม่มีตัวสลับ
    const ctx = await page.context().browser()!.newContext({ viewport: page.viewportSize() ?? undefined, locale: "th-TH" });
    const sp = await ctx.newPage();
    await signIn(sp, single.email, single.password);
    await sp.goto("/");
    if (mobile) await sp.getByTestId("more-button").click();
    await expect(sp.getByTestId(`${prefix}-customer`)).toHaveCount(0);
    await ctx.close();
  } finally { await multi.cleanup(); await single.cleanup(); }
});

test("owner pages check the role on the server (a buyer who types the URL sees a notice, an owner does not)", async ({ page, browser }) => {
  const buyer = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  try {
    await signIn(page, buyer.email, buyer.password);
    for (const path of ["/owner", "/owner/leads", "/owner/reverse", "/owner/income", "/owner/stats"]) {
      await page.goto(path);
      await expect(page.getByTestId("role-required"), path).toBeVisible();
    }
    const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, locale: "th-TH" });
    const op = await ctx.newPage();
    await signIn(op, owner.email, owner.password);
    for (const path of ["/owner", "/owner/leads", "/owner/income"]) {
      await op.goto(path);
      await expect(op.getByTestId("role-required"), path).toHaveCount(0);
    }
    await ctx.close();
  } finally { await buyer.cleanup(); await owner.cleanup(); }
});

test("account page offers the agent / expert application paths until the role is held", async ({ page }) => {
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/account");
    await expect(page.locator('a[href="/expert"]').filter({ hasText: /ซินแส/ })).toBeVisible();
    await expect(page.locator('a[href="/verify"]').filter({ hasText: /นายหน้า/ })).toBeVisible();
    await adminClient().from("profiles").update({ roles: ["customer", "expert"] }).eq("id", u.id);
    await page.reload();
    await expect(page.locator('a[href="/expert"]').filter({ hasText: /สมัครเป็นซินแส/ })).toHaveCount(0);
  } finally { await u.cleanup(); }
});

test("search: 'ให้ AI ค้นหา' is a green primary button", async ({ page }) => {
  const u = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    await signIn(page, u.email, u.password);
    await page.goto("/search");
    const btn = page.getByTestId("nl-go");
    await expect(btn).toBeVisible();
    await expect(btn).toHaveClass(/btn-primary/);
    const bg = await btn.evaluate((el) => getComputedStyle(el).backgroundColor);
    const probe = await page.evaluate(() => { const d = document.createElement("div"); d.style.background = "var(--c-primary)"; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    expect(bg).toBe(probe);
  } finally { await u.cleanup(); }
});

test("'My viewings' lists only my own appointments — an admin does not see everyone's even though RLS lets staff read them", async ({ page }) => {
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const buyer = await createTempUser({ admin: false });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA10 นัดชมของฉัน", offers: [{ type: "sale", price: 3_000_000 }] });
    ids.push(l.id);
    const when = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const ins = await sb.from("viewings").insert({ listing_id: l.id, requester_id: buyer.id, owner_id: owner.id, kind: "onsite", starts_at: when, status: "requested" }).select("id");
    expect(ins.error?.message ?? "ok").toBe("ok");
    // เจ้าของและผู้ซื้อเห็นนัดนี้ แอดมินที่ไม่เกี่ยวข้องไม่เห็น
    for (const [u, n] of [[owner, 1], [buyer, 1], [admin, 0]] as const) {
      await page.context().clearCookies();
      await signIn(page, u.email, u.password);
      await page.goto("/viewings");
      await expect(page.getByTestId("viewing")).toHaveCount(n);
    }
  } finally {
    await sb.from("viewings").delete().eq("listing_id", ids[0] ?? "00000000-0000-0000-0000-000000000000");
    await deleteListings(ids);
    await admin.cleanup(); await owner.cleanup(); await buyer.cleanup();
  }
});

test("an admin who lists a property sees ITS appointments, leads, chats and rental contracts (and only those)", async ({ page }) => {
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const buyer = await createTempUser({ admin: false });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: admin.id, title: "QA10 ประกาศโดยแอดมิน", offers: [{ type: "rent", price: 20000 }] });
    ids.push(l.id);
    const when = new Date(Date.now() + 3 * 86_400_000).toISOString();
    expect((await sb.from("viewings").insert({ listing_id: l.id, requester_id: buyer.id, owner_id: admin.id, kind: "onsite", starts_at: when, status: "requested" }).select("id")).error).toBeNull();
    expect((await sb.from("leads").insert({ listing_id: l.id, owner_id: admin.id, buyer_id: buyer.id, stage: "new", source: "chat" }).select("id")).error).toBeNull();
    expect((await sb.from("conversations").insert({ listing_id: l.id, buyer_id: buyer.id, owner_id: admin.id }).select("id")).error).toBeNull();
    expect((await sb.from("contracts").insert({ listing_id: l.id, owner_id: admin.id, tenant_id: buyer.id, rent_thb: 20000, deposit_thb: 40000, start_date: "2026-12-01", end_date: "2027-11-30", status: "sent", terms_hash: "x" }).select("id")).error).toBeNull();

    await signIn(page, admin.email, admin.password);
    await page.goto("/viewings");
    await expect(page.getByTestId("viewing")).toHaveCount(1);
    await expect(page.getByTestId("viewing")).toHaveAttribute("data-role", "owner");
    await page.goto("/owner/leads");
    await expect(page.getByTestId("lead")).toHaveCount(1);
    await page.goto("/messages");
    await expect(page.getByTestId("conv-item")).toHaveCount(1);
    await page.goto("/contracts");
    await expect(page.getByTestId("contract-row")).toHaveCount(1);          // ไม่เห็นสัญญาของคนอื่น (RLS ให้ทีมงานอ่านได้ทั้งหมด หน้านี้ต้องกรองเอง)
    await page.goto("/owner/income");
    await expect(page.getByTestId("role-required")).toHaveCount(0);
    await expect(page.getByTestId("income-cards")).toBeVisible();
  } finally {
    for (const t of ["viewings", "leads", "conversations", "contracts"]) await sb.from(t).delete().eq("listing_id", ids[0] ?? "00000000-0000-0000-0000-000000000000");
    await deleteListings(ids);
    await admin.cleanup(); await buyer.cleanup();
  }
});
