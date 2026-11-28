"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { saveBrandImage, saveBrandNames, resetBrandImage } from "@/lib/brand/server";
import { validBrandName } from "@/lib/brand/brand";
import { loadSettings, updateSettings } from "@/lib/settings/server";
import { isFeatureFlag, withFlag } from "@/lib/flags/flags";
import { legalToColumn, parseLegal } from "@/lib/listings/legal";

export type ActionResult = { ok: true } | { ok: false; code: string };

function fail(e: unknown): ActionResult {
  const code = (e as Error)?.message;
  if (code?.startsWith("err_")) return { ok: false, code };
  console.error("[admin action] failed:", code);
  return { ok: false, code: "err_unknown" };
}

export async function saveBrandNamesAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const names = {
      nameTh: String(fd.get("nameTh") ?? "").trim(),
      nameEn: String(fd.get("nameEn") ?? "").trim(),
      shortName: String(fd.get("shortName") ?? "").trim(),
      tagline: String(fd.get("tagline") ?? "").trim(),
    };
    if (!Object.values(names).every(validBrandName)) return { ok: false, code: "err_brand_name" };
    if (!(await saveBrandNames(names, user.id))) return { ok: false, code: "err_save_failed" };
    await audit({ by: user.id, role: "admin", action: "brand.names", entity: "platform_settings", entityId: "1" });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function uploadBrandImageAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const kind = fd.get("kind") === "favicon" ? "favicon" : "logo";
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, code: "err_image_type" };
    if (file.size > 1024 * 1024) return { ok: false, code: "err_image_too_big" };
    const res = await saveBrandImage(kind, new Uint8Array(await file.arrayBuffer()), user.id);
    if (!res.ok) return res;
    await audit({ by: user.id, role: "admin", action: "brand.image_upload", entity: "platform_settings", entityId: "1", detail: { kind, version: res.version } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resetBrandImageAction(kind: "logo" | "favicon"): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    if (kind !== "logo" && kind !== "favicon") return { ok: false, code: "err_unknown" };
    if (!(await resetBrandImage(kind, user.id))) return { ok: false, code: "err_save_failed" };
    await audit({ by: user.id, role: "admin", action: "brand.image_reset", entity: "platform_settings", entityId: "1", detail: { kind } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setFeatureFlagAction(flag: string, on: boolean): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    if (!isFeatureFlag(flag) || typeof on !== "boolean") return { ok: false, code: "err_unknown" };
    const flags = withFlag((await loadSettings({ fresh: true })).flags, flag, on);
    if (!(await updateSettings({ flags }, user.id))) return { ok: false, code: "err_save_failed" };
    await audit({ by: user.id, role: "admin", action: "settings.feature_flag", entity: "platform_settings", entityId: "1", detail: { flag, on } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ค่ากำหนดทางกฎหมายที่ใช้ตรวจข้อเสนอ — บันทึกเฉพาะที่ต่างจากค่าเริ่มต้น */
export async function saveLegalAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const n = (k: string) => Number(String(fd.get(k) ?? "").trim());
    const raw = { rent_cap_months: n("rentCap"), short_rent_min_days: n("shortMin"), short_rent_max_days: n("shortMax"), lease_max_years: n("leaseMax"), lease_register_over_years: n("leaseReg") };
    if (Object.values(raw).some((v) => !Number.isFinite(v))) return { ok: false, code: "err_legal_invalid" };
    if (raw.short_rent_max_days >= 30 || raw.short_rent_min_days < 1 || raw.rent_cap_months < 0 || raw.rent_cap_months > 24 || raw.lease_max_years < 1 || raw.lease_max_years > 99) return { ok: false, code: "err_legal_invalid" };
    const cfg = parseLegal(raw);
    if (!(await updateSettings({ legal: legalToColumn(cfg) }, user.id))) return { ok: false, code: "err_save_failed" };
    await audit({ by: user.id, role: "admin", action: "settings.legal", entity: "platform_settings", entityId: "1", detail: { ...legalToColumn(cfg) } });
    revalidatePath("/admin/legal");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
