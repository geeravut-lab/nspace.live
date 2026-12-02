import { test, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, noHorizontalScroll, userClient } from "./helpers";
import { desktopOnly, expect, log, persona } from "./svc-helpers";

test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const CODE = "loan_referral";
const PHONE = "0812345678";

test("partner referral: consent naming the partner, encrypted data, one-time partner link, status updates, withdrawal erases", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  const orig = (await sb.from("service_types").select("active, audience").eq("code", CODE).single()).data!;
  const pname = `QA ธนาคารทดสอบ ${Date.now()}`;
  let partnerId = "";
  try {
    const p = await sb.from("referral_partners").insert({ kind: "loan", name: pname, active: true, is_demo: true, commission_pct: 0.5 }).select("id");
    partnerId = p.data![0].id as string;
    await sb.from("service_types").update({ active: true, audience: "public" }).eq("code", CODE).select("code");

    log("ลูกค้ากรอกคำขอ (เติมจากเครื่องมือสินเชื่อ)");
    const cp = await persona(browser, cust);
    await cp.goto(`/services/${CODE}?price=3000000&amount=2400000&term=30`);
    await expect(cp.getByTestId("ref-amount")).toHaveValue("2400000");
    await expect(cp.getByTestId("ref-term")).toHaveValue("30");
    await expect(cp.getByTestId("ref-submit")).toBeDisabled();                    // ยังไม่เลือกพันธมิตร/ติ๊กยินยอม
    await cp.getByTestId("ref-name").fill("QA ลูกค้าสินเชื่อ");
    await cp.getByTestId("ref-phone").fill(PHONE);
    await cp.getByTestId(`ref-partner-${partnerId}`).check();
    await expect(cp.getByTestId("ref-consent").locator("xpath=..")).toContainText(pname);   // ความยินยอมระบุชื่อพันธมิตร
    await cp.getByTestId("ref-consent").check();
    expect(await noHorizontalScroll(cp)).toBe(true);
    expect((await new AxeBuilder({ page: cp }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
    await cp.getByTestId("ref-submit").click();
    await cp.waitForURL(/\/my-services\/referrals$/, { timeout: 60_000 });
    await expect(cp.locator('[data-testid="ref-row"][data-status="new"]')).toHaveCount(1);
    const row = (await sb.from("service_referrals").select("id, payload_enc, consent_text, status").eq("user_id", cust.id).single()).data!;
    expect(row.payload_enc).toMatch(/^v1\./);
    expect(row.payload_enc).not.toContain(PHONE);                                 // เก็บเข้ารหัส ไม่ใช่ข้อความดิบ
    expect(row.consent_text).toContain(pname);
    // คนอื่น/ลูกค้าคนอื่นอ่านผ่าน RLS ไม่ได้ · ลูกค้าอ่านของตัวเองได้ แต่ไม่เห็นตารางพันธมิตร
    const sc = await userClient(stranger.email, stranger.password);
    expect((await sc.from("service_referrals").select("id")).data ?? []).toHaveLength(0);
    const cc = await userClient(cust.email, cust.password);
    expect((await cc.from("service_referrals").select("id")).data).toHaveLength(1);
    expect((await cc.from("referral_partners").select("id")).data ?? []).toHaveLength(0);

    log("เจ้าหน้าที่เห็นข้อมูล ออกลิงก์ครั้งเดียวให้พันธมิตร + บันทึกค่าตอบแทน");
    const ap = await persona(browser, admin);
    await ap.goto("/admin/services/referrals");
    const item = ap.locator(`[data-testid="ref-item"]`).filter({ hasText: pname });
    await expect(item).toContainText(PHONE);
    await item.getByTestId("ref-issue").click();
    const link = (await item.getByTestId("ref-link").innerText()).split("\n")[0].trim();
    expect(link).toMatch(/\/partner\/r\/[A-Za-z0-9_-]{40,}$/);
    const after = (await sb.from("service_referrals").select("status, token_hash").eq("id", row.id).single()).data!;
    expect(after.status).toBe("sent");
    expect(after.token_hash).toMatch(/^[0-9a-f]{64}$/);                           // เก็บเฉพาะแฮช ไม่เก็บลิงก์
    expect(link).not.toContain(after.token_hash as string);
    await item.getByTestId("ref-comm-status").selectOption("expected");
    await item.getByTestId("ref-comm-amount").fill("12000");
    await item.getByTestId("ref-comm-save").click();
    await expect.poll(async () => Number((await sb.from("service_referrals").select("commission_thb").eq("id", row.id).single()).data?.commission_thb), { timeout: 60_000 }).toBe(12000);

    log("พันธมิตรเปิดลิงก์ (ไม่ต้องล็อกอิน) และอัปเดตสถานะ");
    const ctx = await browser.newContext({ locale: "th-TH" });
    const pg = await ctx.newPage();
    expect((await pg.goto(link))?.status()).toBe(200);
    await expect(pg.getByTestId("partner-lead")).toContainText(PHONE);
    await expect(pg.getByTestId("partner-lead")).toContainText("2400000");
    await pg.getByTestId("pu-status").selectOption("approved");
    await pg.getByTestId("pu-ref").fill("APP-QA-001");
    await pg.getByTestId("pu-save").click();
    await expect.poll(async () => (await sb.from("service_referrals").select("status, partner_ref").eq("id", row.id).single()).data?.status, { timeout: 60_000 }).toBe("approved");
    await cp.goto("/my-services/referrals");
    await expect(cp.locator('[data-testid="ref-row"][data-status="approved"]')).toHaveCount(1);
    // ลิงก์ที่เดาไม่ได้/ผิด = 404
    expect((await pg.goto(link.replace(/.$/, (c) => (c === "a" ? "b" : "a"))))?.status()).toBe(404);

    log("หมดอายุ → 404 · ถอนความยินยอม → ข้อมูลถูกลบ");
    await sb.from("service_referrals").update({ token_expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", row.id);
    expect((await pg.goto(link))?.status()).toBe(404);
    await sb.from("service_referrals").update({ token_expires_at: new Date(Date.now() + 3_600_000).toISOString() }).eq("id", row.id);
    expect((await pg.goto(link))?.status()).toBe(200);
    await cp.reload();
    await cp.getByTestId("ref-withdraw").click();
    await expect(cp.locator('[data-testid="ref-row"][data-status="withdrawn"]')).toHaveCount(1, { timeout: 60_000 });
    const w = (await sb.from("service_referrals").select("payload_enc, status, token_hash").eq("id", row.id).single()).data!;
    expect(w).toMatchObject({ payload_enc: null, status: "withdrawn", token_hash: null });
    expect((await pg.goto(link))?.status()).toBe(404);
    await ctx.close();

    log("ไม่มีพันธมิตรที่เปิดอยู่ → เปิดบริการส่งต่อไม่ได้");
    await sb.from("referral_partners").update({ active: false }).eq("kind", "loan");
    await sb.from("service_types").update({ active: false }).eq("code", CODE);
    await ap.goto("/admin/services/catalog");
    const tr = ap.locator(`[data-testid="svc-type-row"][data-code="${CODE}"]`);
    await tr.locator("summary").click();
    await tr.getByTestId("svc-type-active").check();
    await tr.getByTestId("svc-type-save").click();
    await expect(tr.getByTestId("svc-err")).toBeVisible();
    expect((await sb.from("service_types").select("active").eq("code", CODE).single()).data?.active).toBe(false);
  } finally {
    await sb.from("service_referrals").delete().eq("user_id", cust.id);
    if (partnerId) await sb.from("referral_partners").delete().eq("id", partnerId);
    await sb.from("referral_partners").update({ active: true }).eq("is_demo", true).eq("kind", "loan").like("name", "[DEMO]%");
    await sb.from("service_types").update({ active: orig.active, audience: orig.audience }).eq("code", CODE);
    for (const u of [cust, stranger, admin]) await u.cleanup();
  }
});
void ({} as Browser);
