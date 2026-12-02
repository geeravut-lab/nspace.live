import { test } from "@playwright/test";
import { adminClient, createTempUser, purgeServices } from "./helpers";
import { desktopOnly, expect, log, persona } from "./svc-helpers";

test.use({ actionTimeout: 45_000 });
test.setTimeout(900_000);
const CODE = "housekeeping";   // recurring · ไม่ใช่บริการนำร่องของข้อมูลทดลอง

test("pilot mode: invisible to everyone else, visible to pilot users; per-unit price + add-ons are locked at request", async ({ browser }, info) => {
  test.skip(desktopOnly(info));
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const pilot = await createTempUser({ admin: false, roles: ["customer"] });
  const other = await createTempUser({ admin: false, roles: ["customer"] });
  const orig = (await sb.from("service_types").select("active, audience, price_mode, base_price, options, unit_th, unit_en").eq("code", CODE).single()).data!;
  try {
    await sb.from("service_types").update({ active: true, audience: "pilot", price_mode: "per_unit", base_price: 300, unit_th: "ชั่วโมง", unit_en: "hour", options: [{ code: "supplies", th: "วัสดุทำความสะอาด", en: "Cleaning supplies", price: 200 }, { code: "ironing", th: "รีดผ้า", en: "Ironing", price: 150 }] }).eq("code", CODE).select("code");
    log("คนทั่วไปมองไม่เห็นบริการโหมดทดลอง");
    const op = await persona(browser, other);
    await op.goto("/services");
    await expect(op.locator(`[data-code="${CODE}"]`)).toHaveCount(0);
    expect((await op.goto(`/services/${CODE}`))?.status()).toBe(404);

    log("แอดมินเพิ่มผู้ทดลอง");
    const ap = await persona(browser, admin);
    await ap.goto("/admin/services/pilot");
    await expect(ap.getByTestId("pilot-types").locator(`[data-code="${CODE}"]`)).toBeVisible();
    await ap.getByTestId("pilot-email").fill("nobody-" + Date.now() + "@example.invalid");
    await ap.getByTestId("pilot-add").click();
    await expect(ap.getByTestId("svc-err")).toBeVisible();                       // ไม่มีบัญชี
    await ap.getByTestId("pilot-email").fill(pilot.email);
    await ap.getByTestId("pilot-add").click();
    await expect(ap.getByTestId("pilot-user").filter({ hasText: pilot.email })).toBeVisible({ timeout: 60_000 });

    log("ผู้ทดลองเห็นและขอได้ — คิดราคาต่อหน่วย + ตัวเลือกเสริม");
    const pp = await persona(browser, pilot);
    await pp.goto("/services");
    await expect(pp.locator(`[data-testid="svc-card"][data-code="${CODE}"]`).getByTestId("svc-pilot-badge")).toBeVisible();
    await pp.goto(`/services/${CODE}`);
    await expect(pp.getByTestId("svc-req-total")).toContainText("กรอกจำนวน");
    await pp.getByTestId("svc-req-title").fill("QA แม่บ้านรายครั้ง");
    await pp.getByTestId("svc-req-submit").click();
    await expect(pp.getByTestId("svc-err")).toBeVisible();                       // ไม่ใส่จำนวนหน่วย → ปฏิเสธ
    await pp.getByTestId("svc-req-units").fill("3");
    await expect(pp.getByTestId("svc-req-total")).toContainText("900");
    await pp.getByTestId("svc-req-opt-supplies").check();
    await expect(pp.getByTestId("svc-req-total")).toContainText("1,100");
    await pp.getByTestId("svc-req-submit").click();
    await pp.waitForURL(/\/my-services\/[0-9a-f-]{36}$/);
    const oid = pp.url().split("/").pop()!;
    const o = (await sb.from("service_orders").select("total_thb, units, options").eq("id", oid).single()).data!;
    expect(Number(o.total_thb)).toBe(1100);
    expect(Number(o.units)).toBe(3);
    expect((o.options as { code: string }[]).map((x) => x.code)).toEqual(["supplies"]);
    await expect(pp.getByTestId("svc-options")).toContainText("วัสดุทำความสะอาด");
    // แอดมินเปลี่ยนราคาทีหลัง ใบงานเดิมไม่เปลี่ยน (ราคาล็อกตอนขอ)
    await sb.from("service_types").update({ base_price: 999 }).eq("code", CODE);
    await pp.reload();
    await expect(pp.getByTestId("svc-total")).toContainText("1,100");

    log("เอาออกจากผู้ทดลอง → มองไม่เห็นอีก");
    await ap.reload();
    await ap.getByTestId("pilot-user").filter({ hasText: pilot.email }).getByTestId("pilot-remove").click();
    await expect(ap.getByTestId("pilot-user").filter({ hasText: pilot.email })).toHaveCount(0, { timeout: 60_000 });
    expect((await pp.goto(`/services/${CODE}`))?.status()).toBe(404);
    // เปิดเป็นสาธารณะ → ทุกคนเห็น
    await sb.from("service_types").update({ audience: "public" }).eq("code", CODE);
    expect((await op.goto(`/services/${CODE}`))?.status()).toBe(200);
  } finally {
    await sb.from("service_types").update({ active: orig.active, audience: orig.audience, price_mode: orig.price_mode, base_price: orig.base_price, options: orig.options, unit_th: orig.unit_th, unit_en: orig.unit_en }).eq("code", CODE);
    await sb.from("service_pilot_users").delete().eq("user_id", pilot.id);
    for (const u of [pilot, other, admin]) await purgeServices(u.id);
    for (const u of [pilot, other, admin]) await u.cleanup();
  }
});
