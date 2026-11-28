import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, signIn } from "./helpers";

test.setTimeout(300_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
const ORIGIN = "https://partner.example.com";
const prop = { type: "detached_house", facing_deg: 135, build_year: 2018, land_shape: "square", flags: ["BACK_SUPPORT", "ROAD_CURVE_HUGGING"] };
const owner = { birth_date: "1985-07-14", gender: "female" };

test("partners: create, issue a key once, call the API, quotas, rate limits, revoke, suspend, invoices, widget", async ({ page, browser, request }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const sb = adminClient();
  const names = ["QA9 พาร์ตเนอร์หลัก", "QA9 พาร์ตเนอร์จำกัดอัตรา"];
  try {
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/partners");
    const f = (k: string, v: string) => page.getByTestId(`new-${k}`).fill(v);
    // ข้อมูลผิดถูกปฏิเสธ
    await f("name", names[0]); await f("quota", "100"); await f("hardLimit", "50"); await f("origins", ORIGIN);
    await page.getByTestId("partner-create").click();
    await expect(page.getByTestId("new-err")).toBeVisible();
    await f("hardLimit", "200"); await f("origins", "http://insecure.example.com");
    await page.getByTestId("partner-create").click();
    await expect(page.getByTestId("new-err")).toBeVisible();
    // สร้างจริง: โควตา 3 เพดาน 4 ค่าพื้นฐาน 1000 เกินโควตาครั้งละ 10
    await f("quota", "3"); await f("hardLimit", "4"); await f("baseFee", "1000"); await f("overage", "10"); await f("ratePerMin", "100"); await f("origins", `${ORIGIN}\nhttps://other.example.org`);
    await f("brandName", "Acme Homes"); await f("color", "#aa3300");
    await page.getByTestId("partner-create").click();
    const card = page.locator(`[data-testid="partner"][data-name="${names[0]}"]`);
    await expect(card).toBeVisible();
    expect((await sb.from("api_partners").select("allowed_origins, brand").eq("name", names[0]).single()).data).toMatchObject({ allowed_origins: [ORIGIN, "https://other.example.org"], brand: { name: "Acme Homes", color: "#aa3300", powered_by: true } });
    expect(await serious(page)).toEqual([]);

    // key: แสดงครั้งเดียว เก็บแค่ hash
    await card.getByTestId("key-label").fill("production");
    await card.getByTestId("key-create").click();
    const key = (await card.getByTestId("key-value").innerText()).trim();
    expect(key).toMatch(/^nsk_live_[A-Za-z0-9]{32}$/);
    const krow = (await sb.from("api_keys").select("key_hash, prefix, label").eq("label", "production").single()).data!;
    expect(krow.key_hash).not.toBe(key); expect(JSON.stringify(krow)).not.toContain(key.slice(13));
    await page.reload();
    expect(await page.content()).not.toContain(key);
    const pid = (await sb.from("api_partners").select("id, widget_token").eq("name", names[0]).single()).data!;

    const post = (path: string, body: unknown, k: string | null = key, headers: Record<string, string> = {}) => request.post(path, { headers: { ...(k ? { Authorization: `Bearer ${k}` } : {}), "Content-Type": "application/json", ...headers }, data: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)) });
    expect((await request.get("/api/v1/health")).status()).toBe(200);
    // ยืนยันตัวตน
    for (const bad of [null, "nsk_live_short", "nsk_live_" + "A".repeat(32)]) expect((await post("/api/v1/feng-shui/analyze", { property: prop }, bad)).status(), String(bad)).toBe(401);
    // คำขอไม่ผ่านการตรวจ: ไม่คิดโควตา
    expect((await post("/api/v1/feng-shui/analyze", { property: { ...prop, type: "castle" } })).status()).toBe(422);
    const unk = await post("/api/v1/feng-shui/analyze", { property: { ...prop, flags: ["NOPE"] } });
    expect(unk.status()).toBe(422); expect((await unk.json()).error.code).toBe("unknown_flags");
    expect((await post("/api/v1/feng-shui/analyze", "{not json")).status()).toBe(400);
    expect((await post("/api/v1/feng-shui/analyze", { property: prop }, key, { "Content-Type": "text/plain" })).status()).toBe(415);
    expect((await post("/api/v1/feng-shui/analyze", "x".repeat(30_000))).status()).toBe(413);
    const usage0 = await request.get("/api/v1/usage", { headers: { Authorization: `Bearer ${key}` } });
    expect((await usage0.json()).data.used).toBe(0);
    // สำเร็จ: schema v1 + header โควตา
    const a = await post("/api/v1/feng-shui/analyze", { property: prop, owner });
    expect(a.status()).toBe(200);
    const aj = await a.json();
    expect(aj.data.schema).toBe("feng-shui-result.v1"); expect(aj.data.provider).toBe("nspace"); expect(aj.data.owner.kua).toBeGreaterThan(0);
    expect(a.headers()["x-quota-used"]).toBe("1"); expect(a.headers()["x-quota-included"]).toBe("3"); expect(a.headers()["x-request-id"]).toBeTruthy();
    const m = await post("/api/v1/feng-shui/match", { property: prop, buyer: owner, household: [{ label: "spouse", birth_date: "1983-02-02", gender: "male" }] });
    expect(m.status()).toBe(200); expect((await m.json()).data.summary.people).toBe(2);
    expect((await (await request.get("/api/v1/usage", { headers: { Authorization: `Bearer ${key}` } })).json()).data).toMatchObject({ used: 2, included: 3, hard_limit: 4, by_endpoint: { analyze: 1, match: 1 } });
    // ไม่เก็บเนื้อหา: ไม่มีวันเกิดตกในตารางใด
    for (const t of ["api_usage", "api_keys", "api_partners", "api_invoices"]) expect(JSON.stringify((await sb.from(t).select("*")).data)).not.toContain("1985-07-14");
    expect(JSON.stringify((await sb.from("audit_log").select("detail").like("action", "partner.%")).data)).not.toContain(key);
    // เกินโควตาที่รวมไว้ได้ถึงเพดาน แล้วถูกปฏิเสธ
    expect((await post("/api/v1/feng-shui/analyze", { property: prop })).status()).toBe(200);
    expect((await post("/api/v1/feng-shui/analyze", { property: prop })).status()).toBe(200);
    const over = await post("/api/v1/feng-shui/analyze", { property: prop });
    expect(over.status()).toBe(429); expect((await over.json()).error.code).toBe("quota_exceeded");
    expect((await (await request.get("/api/v1/usage", { headers: { Authorization: `Bearer ${key}` } })).json()).data.used).toBe(4);

    // ใบแจ้งหนี้: เติมการใช้เดือนก่อน 5 ครั้ง (เกิน 2) → 1000 + 2×10 = 1020; ออกแล้วแก้ไม่ได้
    const prev = (() => { const d = new Date(Date.now() + 7 * 3600_000); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); })();
    await sb.from("api_usage").insert({ partner_id: pid.id, month: prev, endpoint: "analyze", calls: 5 });
    await page.goto("/admin/partners");
    await card.getByTestId("invoice-gen").click();
    const inv = card.locator(`[data-testid="pinvoice"][data-period="${prev}"]`);
    await expect(inv.getByTestId("pinvoice-amount")).toContainText("1,020");
    await inv.getByTestId("pinvoice-issue").click();
    await expect(inv).toHaveAttribute("data-status", "issued");
    await card.getByTestId("invoice-gen").click();
    await expect(card.getByTestId("partner-err")).toBeVisible(); // ออกแล้ว = ล็อก
    await inv.getByTestId("pinvoice-paid").click();
    await expect(inv).toHaveAttribute("data-status", "paid");

    // widget: Referer ต้องอยู่ในโดเมนที่อนุญาต
    const embedUrl = `/embed/feng-shui?t=${pid.widget_token}&lang=en`;
    expect((await request.get(embedUrl)).status()).toBe(404);
    expect((await request.get(embedUrl, { headers: { Referer: "https://evil.example.com/p" } })).status()).toBe(404);
    expect((await request.get("/embed/feng-shui?t=nope", { headers: { Referer: ORIGIN + "/p" } })).status()).toBe(404);
    const ok = await request.get(embedUrl, { headers: { Referer: ORIGIN + "/listing/1" } });
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-security-policy"]).toContain("frame-ancestors https:");
    expect(ok.headers()["x-frame-options"]).toBeUndefined();
    expect((await request.get("/")).headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
    // ใช้งานจริงในเบราว์เซอร์ + แบรนด์ + ไม่มีเมนู NSpace
    await sb.from("api_partners").update({ hard_limit: 100, monthly_quota: 100 }).eq("id", pid.id);
    const ctx = await browser.newContext({ locale: "en-GB", viewport: { width: 420, height: 800 } });
    const w = await ctx.newPage();
    await w.goto(embedUrl, { referer: ORIGIN + "/listing/1" });
    await expect(w.getByTestId("embed-brand")).toHaveText("Acme Homes");
    await expect(w.getByTestId("emb-powered")).toBeVisible();
    await expect(w.locator("aside")).toHaveCount(0);
    await w.getByTestId("emb-facing").selectOption("180");
    await w.getByTestId("emb-year").fill("2015");
    await w.getByTestId("emb-go").click();
    await expect(w.getByTestId("emb-result")).toBeVisible();
    expect(Number(await w.getByTestId("emb-result").getAttribute("data-score"))).toBeGreaterThan(0);
    expect(await serious(w)).toEqual([]);
    expect((await sb.from("api_usage").select("calls").eq("partner_id", pid.id).eq("endpoint", "embed").single()).data?.calls).toBe(1);
    await ctx.close();

    // เพิกถอน key → 401; ระงับพาร์ตเนอร์ → 403 และ widget หายไป
    await page.goto("/admin/partners");
    await card.getByTestId("key-revoke").click();
    await expect(card.locator('[data-testid="key-row"][data-revoked="1"]')).toHaveCount(1);
    expect((await post("/api/v1/feng-shui/analyze", { property: prop })).status()).toBe(401);
    await card.getByTestId("key-label").fill("second"); await card.getByTestId("key-create").click();
    const key2 = (await card.getByTestId("key-value").innerText()).trim();
    expect((await post("/api/v1/feng-shui/analyze", { property: prop }, key2)).status()).toBe(200);
    await card.locator("summary").click();
    await card.getByTestId("partner-toggle").click();
    await expect(card).toHaveAttribute("data-status", "suspended");
    const susp = await post("/api/v1/feng-shui/analyze", { property: prop }, key2);
    expect(susp.status()).toBe(403);
    expect((await request.get(embedUrl, { headers: { Referer: ORIGIN + "/p" } })).status()).toBe(404);

    // จำกัดอัตราต่อนาที (พาร์ตเนอร์ที่ 2: 3 ครั้ง/นาที)
    const p2 = (await sb.from("api_partners").insert({ name: names[1], monthly_quota: 100, hard_limit: 100, rate_per_min: 3 }).select("id").single()).data!;
    const gk = (await import("../../src/lib/api/keys")).generateKey();
    await sb.from("api_keys").insert({ partner_id: p2.id, label: "rl", prefix: gk.prefix, key_hash: gk.hash });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await post("/api/v1/feng-shui/analyze", { property: { ...prop, type: "castle" } }, gk.key)).status());
    expect(codes).toEqual([422, 422, 422, 429, 429]);
    const rl = await post("/api/v1/feng-shui/analyze", { property: prop }, gk.key);
    expect(rl.status()).toBe(429); expect(rl.headers()["retry-after"]).toBeTruthy();

    // audit ครบ + ตาราง API อ่านตรงไม่ได้
    expect((await sb.from("audit_log").select("action").like("action", "partner.%")).data?.map((r) => r.action)).toEqual(expect.arrayContaining(["partner.create", "partner.key_create", "partner.key_revoke", "partner.update", "partner.invoice_generate", "partner.invoice_status"]));
    const uc = (await import("./helpers")).userClient;
    const c = await uc(admin.email, admin.password);
    for (const t of ["api_partners", "api_keys", "api_usage", "api_invoices"]) expect((await c.from(t).select("*")).data ?? [], t).toEqual([]);
  } finally {
    await sb.from("api_invoices").delete().in("partner_id", ((await sb.from("api_partners").select("id").in("name", names)).data ?? []).map((p) => p.id));
    await sb.from("api_partners").delete().in("name", names);
    await admin.cleanup();
  }
});

test("developer docs and partner admin fit the screen and pass a11y", async ({ page }, info) => {
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  try {
    expect((await page.goto("/developers"))?.status()).toBe(200);
    await expect(page.getByTestId("dev-docs")).toContainText("feng-shui-result.v1");
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
    if (info.project.name === "mobile") {
      await signIn(page, admin.email, admin.password);
      for (const u of ["/admin/partners", "/developers"]) { expect((await page.goto(u))?.status(), u).toBe(200); expect(await noHorizontalScroll(page), u).toBe(true); expect(await serious(page), u).toEqual([]); }
    }
  } finally { await admin.cleanup(); }
});
