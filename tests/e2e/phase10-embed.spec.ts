import { expect, test, type Page } from "@playwright/test";
import { adminClient, createTempUser, deleteListings, seedListing, signIn } from "./helpers";
import { startFakeAi, type FakeAi } from "./fake-ai";

test.setTimeout(420_000);

test("semantic search: tick embeds published listings; a descriptive question with no filters finds the closest listing by meaning; unpublished listings never appear", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const sb = adminClient();
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const buyer = await createTempUser({ admin: false });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const fake: FakeAi = await startFakeAi();
  const ids: string[] = [];
  // ค่า AI ของแอดมินต้องคืนเดิมเสมอ (เก็บสำเนาก่อนแตะ)
  const before = (await sb.from("ai_settings").select("route_overrides, model_overrides, keys_enc, daily_limit_per_user").eq("id", 1).single()).data!;
  try {
    const canal = await seedListing({ ownerId: owner.id, title: "QA10 บ้านสวนริมคลอง", type: "house", province: "krabi", description: "บ้านสวนเงียบสงบ ติดคลองธรรมชาติ มีพื้นที่ปลูกผักสวนครัวและไม้ผล ลมเย็นสบายทั้งวัน เหมาะกับคนรักธรรมชาติ" });
    const mall = await seedListing({ ownerId: owner.id, title: "QA10 คอนโดใจกลางเมือง", type: "condo", province: "bangkok", description: "คอนโดใกล้ห้างสรรพสินค้าและรถไฟฟ้า ชีวิตคึกคัก ร้านอาหารรอบตึก เดินทางสะดวกมาก" });
    const hidden = await seedListing({ ownerId: owner.id, title: "QA10 บ้านสวนริมคลองฉบับร่าง", type: "house", province: "krabi", status: "draft", description: "บ้านสวนเงียบสงบ ติดคลองธรรมชาติ มีพื้นที่ปลูกผักสวนครัว ฉบับร่างยังไม่เผยแพร่" });
    ids.push(canal.id, mall.id, hidden.id);

    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/ai");
    await page.getByTestId("prov-key-anthropic").fill(fake.keys.anthropic);
    await page.getByTestId("prov-key-google").fill(fake.keys.google);
    await page.getByTestId("ai-save").click();
    await expect(page.getByTestId("ai-ok")).toBeVisible();

    // tick หลายรอบ (รอบละไม่เกิน 8 ประกาศ) จนประกาศทดสอบทั้งสองถูกฝังเวกเตอร์
    await page.goto("/admin/rules");
    const embedded = async () => ((await sb.from("listing_embeddings").select("listing_id").in("listing_id", ids)).data ?? []).map((r) => r.listing_id as string);
    for (let i = 0; i < 6 && (await embedded()).length < 2; i++) { await page.getByTestId("tick-now").click(); await page.waitForTimeout(6000); }
    const got = await embedded();
    expect(got).toEqual(expect.arrayContaining([canal.id, mall.id]));
    expect(got).not.toContain(hidden.id);                          // ฉบับร่างไม่ถูกฝัง/ค้นเจอ
    const row = (await sb.from("listing_embeddings").select("model, content_hash").eq("listing_id", canal.id).single()).data!;
    expect(row.model).toBe("test-fake");
    expect(row.content_hash).toHaveLength(32);

    // ผู้ใช้ถามเชิงบรรยาย (ไม่มีตัวกรอง) → ได้ทรัพย์ที่ "ความหมายใกล้" ก่อน และไม่เห็นฉบับร่าง
    const bp = await page.context().browser()!.newPage({ locale: "th-TH" });
    await signIn(bp, buyer.email, buyer.password);
    await bp.goto("/assistant");
    await bp.getByTestId("as-input").fill("อยากได้ที่เงียบสงบ ติดคลอง ปลูกผักสวนครัวได้ NO_FILTERS");
    await bp.getByTestId("as-send").click();
    await expect(bp.getByTestId("as-assistant").last()).toBeVisible({ timeout: 40_000 });
    const refs = await bp.getByTestId("as-ref").allInnerTexts();
    expect(refs[0]).toContain("QA10 บ้านสวนริมคลอง");
    expect(refs.join("|")).not.toContain("ฉบับร่าง");
    await bp.close();
  } finally {
    await sb.from("listing_embeddings").delete().eq("model", "test-fake");
    await deleteListings(ids);
    await sb.from("ai_settings").update(before).eq("id", 1);
    fake.server.close();
    await admin.cleanup(); await buyer.cleanup(); await owner.cleanup();
  }
});
export type { Page };
