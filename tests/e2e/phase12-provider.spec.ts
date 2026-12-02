import { expect as baseExpect, test, type Browser } from "@playwright/test";
import { adminClient, anonClient, createTempUser, seedProvider, seedServiceOrder, signIn, userClient } from "./helpers";

const expect = baseExpect.configure({ timeout: 45_000 });
test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";
const img = () => Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=", "base64");
const sess = async (browser: Browser, u: { email: string; password: string }) => { const c = await browser.newContext({ locale: "th-TH", viewport: { width: 1280, height: 900 } }); const p = await c.newPage(); await signIn(p, u.email, u.password); return p; };

test("provider: apply → upload documents → staff verifies → approval needs a verified document → provider role + jobs page; documents stay private", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cand = await createTempUser({ admin: false, roles: ["customer"] });
  const other = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const cp = await sess(browser, cand);
    await cp.goto("/account");
    await expect(cp.locator('a[href="/provider/apply"]')).toBeVisible();
    await cp.goto("/provider");
    await expect(cp.getByTestId("provider-home")).toHaveAttribute("data-state", "none");
    await cp.getByTestId("provider-apply-link").click();
    await cp.waitForURL(/\/provider\/apply$/);
    await expect(cp.getByTestId("svc-prov-submit")).toBeDisabled();             // ต้องเลือกบริการ+จังหวัดก่อน
    await cp.getByTestId("svc-prov-name").fill("QA ทีมช่างสมัครใหม่");
    await cp.getByTestId("svc-prov-svc-renovation").check();
    await cp.getByTestId("svc-prov-prov-nonthaburi").click();
    await cp.getByTestId("svc-prov-submit").click();
    await expect(cp.getByTestId("provider-status")).toHaveAttribute("data-status", "pending");
    expect((await sb.from("profiles").select("roles").eq("id", cand.id).single()).data?.roles).not.toContain("provider");   // ยังไม่ได้บทบาท

    await cp.getByTestId("svc-cred-kind").selectOption("id_card");
    await cp.getByTestId("svc-cred-file").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("this is not an image or pdf at all") });
    await cp.getByTestId("svc-cred-submit").click();
    await expect(cp.getByTestId("svc-cred-err")).toBeVisible();                  // ไฟล์ผิดชนิดถูกปฏิเสธ
    await cp.getByTestId("svc-cred-file").setInputFiles({ name: "id.jpg", mimeType: "image/jpeg", buffer: img() });
    await cp.getByTestId("svc-cred-submit").click();
    await expect(cp.locator('[data-testid="cred-row"][data-status="pending"]')).toHaveCount(1);

    // เอกสารเป็นส่วนตัว: เจ้าของเปิดได้ คนอื่นได้ 404
    const provId = (await sb.from("service_providers").select("id").eq("owner_user", cand.id).single()).data!.id as string;
    const credId = (await sb.from("provider_credentials").select("id").eq("provider_id", provId).eq("kind", "id_card").single()).data!.id as string;
    expect((await cp.request.get(`/api/provider/credentials?id=${credId}`, { maxRedirects: 0 })).status()).toBe(302);
    const op = await sess(browser, other);
    expect((await op.request.get(`/api/provider/credentials?id=${credId}`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await op.goto("/provider"))?.status()).toBe(200);
    await expect(op.getByTestId("provider-home")).toHaveAttribute("data-state", "none");

    // แอดมิน: อนุมัติทั้งที่ยังไม่มีเอกสารที่ตรวจแล้ว → ปฏิเสธ; ตรวจเอกสารก่อน แล้วอนุมัติได้
    const ap = await sess(browser, admin);
    await ap.goto("/admin/services/providers");
    const card = ap.locator('[data-testid="adm-provider"][data-name="QA ทีมช่างสมัครใหม่"]');
    await card.getByTestId("svc-prov-approve").click();
    await expect(card.getByTestId("svc-err")).toBeVisible();
    await expect(card).toHaveAttribute("data-status", "pending");
    await card.getByTestId("svc-cred-verify").click();
    await expect(card.locator('[data-testid="adm-cred"][data-status="verified"]')).toHaveCount(1);
    await card.getByTestId("svc-prov-approve").click();
    await expect(card).toHaveAttribute("data-status", "approved");
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", cand.id).single()).data?.roles).toContain("provider");
    await cp.goto("/provider");
    await expect(cp.getByTestId("provider-home")).toHaveAttribute("data-state", "approved");
    // ระงับ → ถอนบทบาท
    await card.getByTestId("svc-prov-note").fill("ทดสอบระงับ");
    await card.getByTestId("svc-prov-suspend").click();
    await expect(card).toHaveAttribute("data-status", "suspended");
    await expect.poll(async () => (await sb.from("profiles").select("roles").eq("id", cand.id).single()).data?.roles).not.toContain("provider");
    // แอดมินอนุมัติตัวเองไม่ได้
    expect((await sb.from("audit_log").select("action").in("action", ["service.provider_approve", "service.credential_review"]).eq("actor_id", admin.id)).data?.length).toBeGreaterThanOrEqual(2);
  } finally { for (const u of [cand, other, admin]) await u.cleanup(); }
});

test("matching rules: licence needed, wrong service/area, then a fitting provider; DB state machine and RLS hold", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const pu = await createTempUser({ admin: false, roles: ["customer"] });
  const pu2 = await createTempUser({ admin: false, roles: ["customer"] });
  const stranger = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const p1 = await seedProvider(pu.id, { name: "QA ช่างไม่มีใบอนุญาต", codes: ["extension_build", "renovation"] });
    const p2 = await seedProvider(pu2.id, { name: "QA ช่างภูเก็ต", codes: ["renovation"], provinces: ["phuket"] });
    const oid = await seedServiceOrder({ customerId: cust.id, providerId: null, status: "requested", code: "extension_build", title: "QA ต่อเติมที่ต้องใช้ใบอนุญาต" });
    const ap = await sess(browser, admin);
    await ap.goto(`/admin/services/${oid}`);
    // ต้องใช้ใบอนุญาต: ผู้ให้บริการยังไม่มีใบอนุญาตที่ตรวจแล้ว → ปฏิเสธ
    await ap.getByTestId("svc-match-select").selectOption(p1);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-match-form").getByTestId("svc-err")).toBeVisible();
    expect((await sb.from("service_orders").select("status").eq("id", oid).single()).data?.status).toBe("requested");
    // ใบอนุญาตที่ "รอตรวจ" ยังไม่พอ; ที่ตรวจแล้วแต่หมดอายุก็ไม่พอ; ที่ตรวจแล้วและยังไม่หมดอายุ = ผ่าน
    const mk = async (status: string, expires: string | null) => sb.from("provider_credentials").insert({ provider_id: p1, kind: "license", storage_path: `${p1}/x.jpg`, status, expires_on: expires, ...(status === "pending" ? {} : { reviewed_by: admin.id, reviewed_at: new Date().toISOString() }) }).select("id");
    await mk("pending", null);
    await mk("verified", "2020-01-01");
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-match-form").getByTestId("svc-err")).toBeVisible();
    await mk("verified", "2099-01-01");
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-status")).toContainText("จับคู่");
    expect((await sb.from("service_orders").select("status, provider_id").eq("id", oid).single()).data).toMatchObject({ status: "matched", provider_id: p1 });
    // ผู้ให้บริการผิดจังหวัด → ปฏิเสธ (ใบงานจังหวัดนนทบุรี vs ผู้ให้บริการภูเก็ต)
    const oid2 = await seedServiceOrder({ customerId: cust.id, providerId: null, status: "requested", title: "QA ผิดพื้นที่" });
    await ap.goto(`/admin/services/${oid2}`);
    await ap.getByTestId("svc-match-select").selectOption(p2);
    await ap.getByTestId("svc-match-send").click();
    await expect(ap.getByTestId("svc-match-form").getByTestId("svc-err")).toBeVisible();

    // ───────── เครื่องจักรสถานะที่ฐานข้อมูล (ไม่ผ่านปุ่ม) ─────────
    const bad = async (id: string, to: string) => (await sb.from("service_orders").update({ status: to }).eq("id", id).select("id")).error;
    expect(await bad(oid2, "accepted")).not.toBeNull();
    expect(await bad(oid2, "in_progress")).not.toBeNull();
    const closed = await seedServiceOrder({ customerId: cust.id, providerId: p1, status: "closed", title: "QA ปิดแล้ว" });
    expect(await bad(closed, "in_progress")).not.toBeNull();
    expect(await bad(oid2, "cancelled")).toBeNull();                       // ยกเลิกจากขั้นต้นได้

    // ───────── RLS: ใครเห็นอะไร ─────────
    const cc = await userClient(cust.email, cust.password), pc = await userClient(pu.email, pu.password), sc = await userClient(stranger.email, stranger.password), anon = anonClient();
    expect((await cc.from("service_orders").select("id").eq("id", oid)).data).toHaveLength(1);        // ลูกค้าเห็นของตัวเอง
    expect((await pc.from("service_orders").select("id").eq("id", oid)).data).toHaveLength(1);        // ผู้ให้บริการที่ถูกจับคู่เห็น
    expect((await sc.from("service_orders").select("id").eq("id", oid)).data).toHaveLength(0);        // คนอื่นไม่เห็น
    expect((await (await userClient(pu2.email, pu2.password)).from("service_orders").select("id").eq("id", oid)).data).toHaveLength(0);
    expect((await anon.from("service_orders").select("id").limit(1)).error).not.toBeNull();           // ไม่ล็อกอิน = ไม่มีสิทธิ์
    expect((await anon.from("service_types").select("code").limit(100)).data).toHaveLength(49);       // แคตตาล็อกเป็นสาธารณะ
    expect((await anon.from("provider_credentials").select("id").limit(1)).error).not.toBeNull();
    for (const c of [cc, pc, sc]) {
      expect((await c.from("service_orders").update({ status: "closed", total_thb: 1 }).eq("id", oid).select("id")).data ?? []).toHaveLength(0);   // เขียนเองไม่ได้
      expect((await c.from("service_orders").insert({ customer_id: cust.id, service_code: "renovation", title: "QA bypass" }).select("id")).error).not.toBeNull();
      expect((await c.from("service_milestones").update({ status: "paid" }).eq("order_id", oid).select("id")).data ?? []).toHaveLength(0);
    }
    expect((await sc.from("service_providers").select("id, status").eq("id", p1)).data).toHaveLength(1);   // ผู้ให้บริการที่อนุมัติแล้วเป็นข้อมูลสาธารณะ (ชื่อ/คะแนน)
    // ที่เก็บรูปเป็นส่วนตัว: ผู้ใช้ listing/ดาวน์โหลดโดยตรงไม่ได้
    expect((await sc.storage.from("service-media").list(oid)).data ?? []).toHaveLength(0);
    expect((await sc.storage.from("provider-docs").list(p1)).data ?? []).toHaveLength(0);
  } finally { for (const u of [stranger, pu2, pu, cust, admin]) await u.cleanup(); }
});

test("admin catalogue: switch a service on/off, template totals must be 100%; inactive services are not requestable", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const cust = await createTempUser({ admin: false, roles: ["customer"] });
  const orig = (await sb.from("service_types").select("active, price_mode, base_price").eq("code", "inspect_property").single()).data!;
  const before = orig.active as boolean;
  try {
    const ap = await sess(browser, admin);
    await ap.goto("/admin/services/catalog");
    const row = ap.locator('[data-testid="svc-type-row"][data-code="inspect_property"]');
    await row.locator("summary").click();
    await row.getByTestId("svc-type-deposit_pct").fill("90");
    await expect(row.getByTestId("svc-type-save")).toBeDisabled();             // 90+40+20+10 ≠ 100
    await row.getByTestId("svc-type-deposit_pct").fill("30");
    // เปิดบริการ "นัดเข้าทำ" โดยไม่ตั้งราคาไม่ได้ (ระบบไม่ตั้งราคาแทนแอดมิน)
    await row.getByTestId("svc-type-active").check();
    await row.getByTestId("svc-type-save").click();
    await expect(row.getByTestId("svc-err")).toBeVisible();
    expect((await sb.from("service_types").select("active").eq("code", "inspect_property").single()).data?.active).toBe(before);
    // บริการส่งต่อพันธมิตร (referral) ยังเปิดไม่ได้เลย
    const ref = ap.locator('[data-testid="svc-type-row"][data-code="loan_referral"]');
    await ref.locator("summary").click();
    await ref.getByTestId("svc-type-active").check();
    await ref.getByTestId("svc-type-save").click();
    await expect(ref.getByTestId("svc-err")).toBeVisible();
    expect((await sb.from("service_types").select("active").eq("code", "loan_referral").single()).data?.active).toBe(false);
    // ตั้งราคาตายตัวแล้วเปิดได้ → ลูกค้าเห็นราคาและขอได้
    await row.getByTestId("svc-type-mode").selectOption("fixed");
    await row.getByTestId("svc-type-price").fill("4200");
    await row.getByTestId("svc-type-save").click();
    await expect.poll(async () => (await sb.from("service_types").select("active, base_price").eq("code", "inspect_property").single()).data?.active, { timeout: 60_000 }).toBe(true);
    const cp = await sess(browser, cust);
    await cp.goto("/services/inspect_property");
    await expect(cp.getByTestId("svc-req-total")).toContainText("4,200");
    // ปิดกลับ → ขอไม่ได้อีก
    await sb.from("service_types").update({ active: false }).eq("code", "inspect_property");
    await cp.goto("/services/inspect_property");
    await expect(cp.getByTestId("svc-soon")).toBeVisible();
    expect((await sb.from("service_orders").select("id", { count: "exact", head: true }).eq("customer_id", cust.id)).count).toBe(0);
  } finally {
    await sb.from("service_types").update({ active: before, price_mode: orig.price_mode, base_price: orig.base_price }).eq("code", "inspect_property");
    await sb.from("service_types").update({ active: false }).eq("code", "loan_referral");
    for (const u of [cust, admin]) await u.cleanup();
  }
});
