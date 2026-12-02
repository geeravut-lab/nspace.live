import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, anonClient, createTempUser, deleteListings, freeReports, noHorizontalScroll, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(240_000);
const desktopOnly = (info: { project: { name: string } }) => info.project.name !== "desktop";

const GOOD = {
  facing_deg: 180, facing_source: "door", year_built: 2024, land_shape: "square",
  fs_flags: ["BACK_SUPPORT", "FRONT_OPEN_MINGTANG", "ROAD_CURVE_HUGGING", "LAND_SQUARE_RECT", "DOOR_BRIGHT_SPACIOUS", "INT_GOOD_LIGHT_AIR"],
};
const BAD = {
  facing_deg: 90, facing_source: "user", year_built: 1998, land_shape: "triangle",
  fs_flags: ["ROAD_T_JUNCTION", "NB_POWER_POLE_DOOR", "INT_TOILET_CENTER", "BACK_EMPTY", "LAND_TRIANGLE"],
};

test("signed-out visitor sees the privacy note and a sign-in prompt on /match", async ({ page }) => {
  await page.goto("/match");
  await expect(page.getByTestId("match-privacy")).toBeVisible();
  await expect(page.getByTestId("match-login")).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
  const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
  expect(res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});

test("listing shows feng shui panel, card pill, report, sorting and min-score filter", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  const restorePrices = await freeReports();
  try {
    const good = await seedListing({ ownerId: owner.id, title: "QA ฮวงจุ้ยดี", extra: GOOD });
    const bad = await seedListing({ ownerId: owner.id, title: "QA ฮวงจุ้ยแย่", extra: BAD });
    const none = await seedListing({ ownerId: owner.id, title: "QA ไม่มีข้อมูลฮวงจุ้ย" });
    ids.push(good.id, bad.id, none.id);

    await page.goto("/search?q=QA&sort=match");
    const pills = page.getByTestId("match-pill");
    await expect(pills).toHaveCount(2); // ไม่มีข้อมูล = ไม่ให้คะแนนลอย ๆ
    const first = page.getByTestId("listing-card").first();
    await expect(first).toContainText("QA ฮวงจุ้ยดี");
    const goodScore = Number(await first.getByTestId("match-pill").getAttribute("data-score"));
    const badScore = Number(await page.getByTestId("listing-card").nth(1).getByTestId("match-pill").getAttribute("data-score"));
    expect(goodScore).toBeGreaterThan(badScore);
    expect(await noHorizontalScroll(page)).toBe(true);

    await page.goto(`/search?q=QA&minmatch=${goodScore}`);
    await expect(page.getByTestId("listing-card")).toHaveCount(1);
    await expect(page.getByTestId("listing-card").first()).toContainText("QA ฮวงจุ้ยดี");

    await page.goto(`/p/${good.slug}`);
    await expect(page.getByTestId("fs-panel")).toBeVisible();
    await expect(page.getByTestId("fs-score")).toContainText(String(goodScore));
    await expect(page.getByTestId("fs-cta-profile")).toBeVisible();
    await page.getByTestId("fs-report-link").click();
    await page.waitForURL(/\/fengshui$/);
    await expect(page.getByTestId("fs-report-score")).toHaveText(String(goodScore));
    await expect(page.getByTestId("fs-chart")).toBeVisible();
    await expect(page.getByTestId("fs-report")).toContainText("ความเชื่อ");
    const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")}`)).toEqual([]);

    await page.goto(`/p/${none.slug}`);
    await expect(page.getByTestId("fs-panel")).toHaveCount(0);
    await page.goto(`/p/${none.slug}/fengshui`);
    await expect(page.getByTestId("fs-nodata")).toBeVisible();
  } finally {
    await restorePrices();
    await deleteListings(ids);
    await owner.cleanup();
  }
});

test("buyer profile is encrypted at rest, unreadable by clients, personalises scores, and is deletable", async ({ page }, info) => {
  const user = await createTempUser({ admin: false, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  const restorePrices = await freeReports();
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA คู่ฮวงจุ้ย " + info.project.name, extra: GOOD });
    ids.push(l.id);
    await signIn(page, user.email, user.password);
    await page.goto("/match");
    await expect(page.getByTestId("pii-off")).toHaveCount(0);
    await expect(page.getByTestId("pf-save")).toBeDisabled(); // ยังไม่ติ๊กยินยอม
    await page.getByTestId("pf-birth").fill("1985-06-01");
    await page.getByTestId("pf-gender").selectOption("male");
    await page.getByTestId("pf-add-member").click();
    await page.getByTestId("pf-member").first().getByRole("textbox").first().fill("คู่ใจ");
    await page.getByTestId("pf-member").first().locator("input[type=date]").fill("1988-03-03");
    await page.getByTestId("pf-consent").check();
    await page.getByTestId("pf-save").click();
    await expect(page.getByTestId("pf-ok")).toBeVisible();
    await expect(page.getByTestId("kua-number")).toHaveText("6", { timeout: 60_000 });
    await expect(page.getByTestId("pf-birth")).toHaveValue("1985-06-01"); // ฟอร์มไม่รีเซ็ต

    // เก็บแบบเข้ารหัส: ไม่มีวันเกิดเป็นข้อความธรรมดา
    const row = await sb.from("buyer_profiles").select("payload_enc").eq("user_id", user.id).single();
    expect(row.data?.payload_enc.startsWith("v1.")).toBe(true);
    expect(row.data?.payload_enc).not.toContain("1985");
    // ยิงตรงด้วย key ผู้ใช้/สาธารณะ: อ่านไม่ได้ แม้แต่ของตัวเอง
    const uc = await userClient(user.email, user.password);
    const mine = await uc.from("buyer_profiles").select("*");
    expect(mine.data ?? []).toEqual([]);
    expect((await uc.from("buyer_profiles").insert({ user_id: user.id, payload_enc: "x" })).error).toBeTruthy();
    expect((await anonClient().from("buyer_profiles").select("*")).data ?? []).toEqual([]);
    expect((await uc.from("feng_shui_provider").select("*")).data ?? []).toEqual([]);
    expect((await uc.from("feng_shui_cache").select("*")).data ?? []).toEqual([]);
    const consent = await sb.from("consents").select("granted").eq("user_id", user.id).eq("purpose", "feng_shui_profile").order("at", { ascending: false }).limit(1);
    expect(consent.data?.[0]?.granted).toBe(true);

    // คะแนนเฉพาะตัว
    await page.goto("/search?q=QA คู่ฮวงจุ้ย");
    await expect(page.getByTestId("match-pill").first()).toHaveAttribute("data-personal", "1");
    await page.goto("/match");
    await expect(page.getByTestId("match-top").getByTestId("listing-card").first()).toBeVisible();
    await page.goto(`/p/${l.slug}/fengshui`);
    await expect(page.getByTestId("fs-household")).toContainText("คู่ใจ");
    await expect(page.getByTestId("fs-household")).not.toContainText("1988");

    // ส่งออกข้อมูล (PDPA) มีโปรไฟล์ที่ถอดรหัสแล้วเฉพาะของผู้ใช้เอง
    // ถอนความยินยอมที่หน้า privacy = ลบโปรไฟล์จริง
    await page.goto("/match");
    page.once("dialog", (d) => void d.accept());
    await page.getByTestId("pf-delete").click();
    await expect(page.getByTestId("pf-birth")).toHaveValue("", { timeout: 60_000 });
    await expect.poll(async () => (await sb.from("buyer_profiles").select("user_id").eq("user_id", user.id)).data?.length).toBe(0);
    const after = await sb.from("consents").select("granted").eq("user_id", user.id).eq("purpose", "feng_shui_profile").order("at", { ascending: false }).limit(1);
    expect(after.data?.[0]?.granted).toBe(false);
    await page.goto(`/search?q=${encodeURIComponent("QA คู่ฮวงจุ้ย")}`);
    await expect(page.getByTestId("match-pill").first()).toHaveAttribute("data-personal", "0");
    expect(await noHorizontalScroll(page)).toBe(true);
  } finally {
    await restorePrices();
    await deleteListings(ids);
    await user.cleanup();
    await owner.cleanup();
  }
});

test("editor: flags, remedied flag and phone compass reading are saved", async ({ page }) => {
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const sb = adminClient();
  const ids: string[] = [];
  try {
    const l = await seedListing({ ownerId: owner.id, title: "QA แก้ไขฮวงจุ้ย", status: "draft" });
    ids.push(l.id);
    await signIn(page, owner.email, owner.password);
    await page.goto(`/owner/${l.id}/edit`);
    await page.getByTestId("step-3").click();
    await expect(page.getByTestId("fs-section")).toBeVisible();

    // เข็มทิศ: จำลอง event ของเซนเซอร์ (alpha 90° → ทิศหัน 270°)
    await page.getByTestId("fs-compass-start").click();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(120);
      await page.evaluate(() => {
        const e = new Event("deviceorientationabsolute") as Event & { absolute: boolean; alpha: number };
        e.absolute = true; e.alpha = 90;
        window.dispatchEvent(e);
      });
    }
    await expect(page.getByTestId("fs-compass-reading")).toContainText("270°");
    await page.getByTestId("fs-compass-use").click();
    await expect(page.getByTestId("f-facing_deg")).toHaveValue("270");
    await expect(page.getByTestId("fs-facing-info")).toContainText("W");

    await page.getByTestId("fs-group-road").locator("summary").click();
    await page.getByTestId("fs-flag-ROAD_T_JUNCTION").check();
    await page.getByTestId("fs-rem-ROAD_T_JUNCTION").check();
    await page.getByTestId("fs-group-back").locator("summary").click();
    await page.getByTestId("fs-flag-BACK_SUPPORT").check();
    await page.getByTestId("fs-land-shape").selectOption("rectangle");
    await expect(page.getByTestId("fs-flag-count")).toContainText("2");
    await page.getByTestId("step-4").click(); // บังคับบันทึก
    await expect.poll(async () => (await sb.from("listings").select("facing_deg, facing_source, fs_flags, fs_flags_remedied, land_shape").eq("id", l.id).single()).data, { timeout: 15_000 }).toMatchObject({
      facing_deg: 270, facing_source: "compass", land_shape: "rectangle", fs_flags_remedied: ["ROAD_T_JUNCTION"],
    });
    const row = (await sb.from("listings").select("fs_flags").eq("id", l.id).single()).data!;
    expect([...row.fs_flags].sort()).toEqual(["BACK_SUPPORT", "ROAD_T_JUNCTION"]);

    // ยกเลิกติ๊ก flag ที่แก้แล้ว → "แก้ไขแล้ว" ถูกล้างตาม
    await page.getByTestId("step-3").click();
    await page.getByTestId("fs-group-road").locator("summary").click();
    await page.getByTestId("fs-flag-ROAD_T_JUNCTION").uncheck();
    await page.getByTestId("step-4").click();
    await expect.poll(async () => (await sb.from("listings").select("fs_flags_remedied").eq("id", l.id).single()).data?.fs_flags_remedied, { timeout: 15_000 }).toEqual([]);

    // ยิง API ตรงด้วยค่าที่ไม่รู้จัก → ไม่ถูกบันทึก
    const uc = await userClient(owner.email, owner.password);
    const direct = await uc.from("listings").update({ fs_flags: ["HACK"] }).eq("id", l.id).select("id");
    expect(direct.data ?? []).toEqual([]);
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});

test("admin configures the external provider; key is stored encrypted and never shown back", async ({ page }, info) => {
  test.skip(desktopOnly(info));
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const plain = await createTempUser({ admin: false, roles: ["customer"] });
  const sb = adminClient();
  try {
    await signIn(page, plain.email, plain.password);
    expect((await page.goto("/admin/feng-shui"))?.status()).toBe(404);
    await page.context().clearCookies();
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/feng-shui");
    await expect(page.getByTestId("fs-provider-form")).toBeVisible();

    await page.getByTestId("fsp-provider").selectOption("generic");
    await page.getByTestId("fsp-mode").selectOption("compare");
    await page.getByTestId("fsp-endpoint").fill("http://127.0.0.1/x");
    await page.getByTestId("fsp-save").click();
    await expect(page.getByTestId("fsp-error")).toContainText("https");
    await page.getByTestId("fsp-endpoint").fill("https://fs-provider.example.com/analyze");
    await page.getByTestId("fsp-key").fill("sk-test-SECRET-1234");
    await page.getByTestId("fsp-save").click();
    await expect(page.getByTestId("fsp-ok")).toBeVisible();
    await expect(page.getByTestId("fsp-key-state")).toContainText("ตั้งค่าแล้ว");
    await expect(page.getByTestId("fsp-key")).toHaveValue("");
    expect(await page.content()).not.toContain("sk-test-SECRET");

    const row = (await sb.from("feng_shui_provider").select("*").eq("id", 1).single()).data!;
    expect(row.provider).toBe("generic");
    expect(row.mode).toBe("compare");
    expect(row.key_enc).toBeTruthy();
    expect(row.key_enc).not.toContain("sk-test");
    const audit = await sb.from("audit_log").select("action, detail").eq("actor_id", admin.id).eq("action", "fengshui.provider_update").limit(1);
    expect(audit.data?.length).toBe(1);
    expect(JSON.stringify(audit.data)).not.toContain("sk-test");

    // ทดสอบเรียก: โดเมนปลอมเรียกไม่สำเร็จ → แจ้งผิดพลาดอย่างสุภาพ (ไม่ค้าง ไม่ 500)
    await page.getByTestId("fsp-test").click();
    await expect(page.getByTestId("fsp-error")).toBeVisible({ timeout: 30_000 });
  } finally {
    await sb.from("feng_shui_provider").update({ provider: "builtin", mode: "off", endpoint: null, key_enc: null }).eq("id", 1);
    await admin.cleanup();
    await plain.cleanup();
  }
});
