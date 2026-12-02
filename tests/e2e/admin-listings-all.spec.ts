import { expect, test } from "@playwright/test";
import { createTempUser, deleteListings, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
test("admin listings: the 'All' tab lists every listing (published, draft, queue) and is the selected tab", async ({ page }) => {
  const admin = await createTempUser({ admin: true, roles: ["customer"] });
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    const pub = await seedListing({ ownerId: owner.id, title: "QA ALL published" });
    const draft = await seedListing({ ownerId: owner.id, title: "QA ALL draft", status: "draft" });
    ids.push(pub.id, draft.id);
    await signIn(page, admin.email, admin.password);
    await page.goto("/admin/listings?status=all");
    await expect(page.getByTestId("adm-tab-all")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("adm-tab-pending_review")).toHaveAttribute("aria-selected", "false");
    await expect(page.locator(`[data-testid="adm-item"][data-slug="${pub.slug}"]`)).toBeVisible();
    await expect(page.locator(`[data-testid="adm-item"][data-slug="${draft.slug}"]`)).toBeVisible();
    // แท็บอื่นยังกรองตามเดิม
    await page.goto("/admin/listings?status=draft");
    await expect(page.locator(`[data-testid="adm-item"][data-slug="${draft.slug}"]`)).toBeVisible();
    await expect(page.locator(`[data-testid="adm-item"][data-slug="${pub.slug}"]`)).toHaveCount(0);
  } finally { await deleteListings(ids); await owner.cleanup(); await admin.cleanup(); }
});
