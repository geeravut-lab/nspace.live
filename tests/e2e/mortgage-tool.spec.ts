import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createTempUser, deleteListings, noHorizontalScroll, seedListing } from "./helpers";

test.setTimeout(180_000);
const serious = async (page: Page) => {
  const res = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
  return res.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
};

// ตัวเลขอ้างอิงจากตัวอย่างต้นแบบ: ราคา 5,000,000 · ดาวน์ 10% (วงเงินกู้ 4,500,000) · 3% · 30 ปี → ค่างวด 18,972, งวดแรก เงินต้น 41% / ดอกเบี้ย 59%
async function fillReference(page: Page) {
  await page.getByTestId("calc-price").fill("5000000");
  await page.getByTestId("calc-down").fill("10");
  await page.getByTestId("calc-rate").fill("3");
  await page.getByTestId("calc-years").fill("30");
}

test("mortgage tool: monthly, principal/interest split by repayment, upfront costs, two-way loan/downpayment, reset", async ({ page }) => {
  await page.goto("/calculators");
  await expect(page.getByTestId("mortgage-panel")).toBeVisible();
  await fillReference(page);
  await expect(page.getByTestId("out-monthly")).toContainText("18,972");
  await expect(page.getByTestId("calc-loanamt")).toHaveValue("4500000");
  await expect(page.getByTestId("mort-split-text")).toContainText("41%");
  await expect(page.getByTestId("mort-split-text")).toContainText("59%");
  await expect(page.getByTestId("out-down")).toContainText("500,000");
  await expect(page.getByTestId("out-mfee")).toContainText("45,000");
  await expect(page.getByTestId("out-tfee")).toContainText("50,000");
  await expect(page.getByTestId("out-upfront")).toContainText("595,000");
  await expect(page.getByTestId("out-interest")).toContainText("2,329,985");

  // เลื่อนไปงวดที่ 180 → เงินต้นต่องวดสูงขึ้น (12,074) ดอกเบี้ยลดลง
  await page.getByTestId("mort-slider").fill("180");
  await expect(page.getByTestId("mort-split-text")).toContainText("180");
  await expect(page.getByTestId("mort-split-text")).not.toContainText("41%");

  // แก้วงเงินกู้ตรงๆ → %ดาวน์คำนวณกลับ (และค่างวดตาม)
  await page.getByTestId("calc-loanamt").fill("4000000");
  await expect(page.getByTestId("calc-down")).toHaveValue("20");
  await expect(page.getByTestId("out-down")).toContainText("1,000,000");
  await expect(page.getByTestId("out-monthly")).toContainText("16,864");
  // แก้ %ดาวน์ → วงเงินกู้ตาม
  await page.getByTestId("calc-down").fill("0");
  await expect(page.getByTestId("calc-loanamt")).toHaveValue("5000000");

  // คำนวณใหม่ = กลับค่าตั้งต้น (ราคาเริ่มต้นของหน้านี้)
  await page.getByTestId("mort-reset").click();
  await expect(page.getByTestId("calc-price")).toHaveValue("3000000");
  await expect(page.getByTestId("mort-slider")).toHaveValue("1");
});

test("mortgage tool: charts, rate/term comparison, affordability gauge, edge inputs; no overflow, no serious a11y issues", async ({ page }) => {
  await page.goto("/calculators");
  await fillReference(page);
  await expect(page.getByTestId("mort-details")).toHaveJSProperty("open", true);
  await expect(page.getByRole("img", { name: /฿4,500,000/ }).first()).toBeVisible();
  const rateRows = page.getByTestId("mort-cmp-rate").locator("tbody tr");
  await expect(rateRows).toHaveCount(4);
  await expect(rateRows.nth(0)).toContainText("18,972"); // 3% (ค่าปัจจุบัน)
  await expect(rateRows.nth(0)).toHaveAttribute("aria-current", "true");
  await expect(rateRows.nth(3)).toContainText("26,980");
  const yearRows = page.getByTestId("mort-cmp-years").locator("tbody tr");
  await expect(yearRows).toHaveCount(4);
  await expect(yearRows.nth(0)).toContainText("24,957");

  // ผ่อนไหวไหม: รายได้ 55,000 → 34% = เหลือง; 90,000 → เขียว; 30,000 → แดง
  await expect(page.getByTestId("mort-afford-text")).toHaveCount(0);
  await page.getByTestId("mort-income").fill("55000");
  await expect(page.getByTestId("mort-afford-text")).toContainText("34%");
  await page.getByTestId("mort-income").fill("90000");
  await expect(page.getByTestId("mort-afford-text")).toContainText("21%");
  await page.getByTestId("mort-income").fill("30000");
  await expect(page.getByTestId("mort-afford-text")).toContainText("63%");

  // ค่าขอบ: ดอกเบี้ย 0 / ระยะ 0 / ราคา 0 / ข้อความ ไม่ทำให้หน้าพังหรือขึ้น NaN
  for (const [id, v] of [["calc-rate", "0"], ["calc-years", "0"], ["calc-price", "0"], ["calc-price", "abc"], ["calc-years", "999"]] as const) {
    await page.getByTestId(id).fill(v);
    await expect(page.getByTestId("mortgage-panel")).not.toContainText("NaN");
    await expect(page.getByTestId("mortgage-panel")).not.toContainText("Infinity");
  }
  await page.getByTestId("mort-reset").click();
  await fillReference(page);
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await serious(page)).toEqual([]);
});

test("mortgage tool: appears on a for-sale listing page with the listing price, expands, and is absent for rent-only listings", async ({ page }) => {
  const owner = await createTempUser({ admin: false });
  const ids: string[] = [];
  try {
    const sale = await seedListing({ ownerId: owner.id, title: "QA mortgage sale", offers: [{ type: "sale", price: 5_000_000 }] });
    const rent = await seedListing({ ownerId: owner.id, title: "QA mortgage rent", offers: [{ type: "rent", price: 15_000 }] });
    ids.push(sale.id, rent.id);
    await page.goto(`/p/${sale.slug}`);
    const w = page.getByTestId("listing-mortgage");
    await expect(w).toBeVisible();
    await expect(w.getByTestId("calc-price")).toHaveValue("5000000");
    await expect(w.getByTestId("out-monthly")).toContainText("฿");
    await expect(w.getByTestId("mort-details")).toHaveJSProperty("open", false);
    await w.getByTestId("calc-rate").fill("3");
    await w.getByTestId("calc-years").fill("30");
    await w.getByTestId("calc-down").fill("10");
    await expect(w.getByTestId("out-monthly")).toContainText("18,972");
    await w.locator("summary").click();
    await expect(w.getByTestId("mort-cmp-rate")).toBeVisible();
    await expect(w.getByTestId("mort-open-full")).toHaveAttribute("href", "/calculators?price=5000000");
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);

    await page.goto(`/p/${rent.slug}`);
    await expect(page.getByTestId("listing-page")).toBeVisible();
    await expect(page.getByTestId("listing-mortgage")).toHaveCount(0);
  } finally {
    await deleteListings(ids);
    await owner.cleanup();
  }
});
