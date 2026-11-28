import "server-only";
import { cache } from "react";
import { loadSettings, updateSettings } from "@/lib/settings/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  brandImagePath,
  brandToColumn,
  checkFavicon,
  checkLogo,
  parseBrand,
  type Brand,
  type BrandImageKind,
} from "./brand";

export const BRAND_BUCKET = "brand-assets";

export const loadBrand = cache(async (): Promise<Brand> => parseBrand((await loadSettings()).brand));

export async function saveBrandNames(
  names: Pick<Brand, "nameTh" | "nameEn" | "shortName" | "tagline">,
  by: string,
): Promise<boolean> {
  const current = parseBrand((await loadSettings({ fresh: true })).brand);
  return updateSettings({ brand: brandToColumn({ ...current, ...names }) }, by);
}

/**
 * อัปโหลดไฟล์ใหม่ → ชี้ settings ไปไฟล์ใหม่ → ลบไฟล์เก่า (ไม่มีช่วงที่ไม่มีรูป)
 * เขียน settings ไม่สำเร็จ = ลบไฟล์ใหม่ทิ้ง ใช้รูปเดิมต่อ
 */
export async function saveBrandImage(
  kind: BrandImageKind,
  bytes: Uint8Array,
  by: string,
): Promise<{ ok: true; version: number } | { ok: false; code: string }> {
  const check = kind === "favicon" ? checkFavicon(bytes) : checkLogo(bytes);
  if (!check.ok) return check;
  const current = parseBrand((await loadSettings({ fresh: true })).brand);
  const old = kind === "logo" ? current.logo : current.favicon;
  const ref = { mime: check.mime, version: Date.now() };
  const path = brandImagePath(kind, ref);
  const storage = supabaseAdmin().storage.from(BRAND_BUCKET);
  const up = await storage.upload(path, bytes, { contentType: check.mime, upsert: false });
  if (up.error) {
    console.error("[brand] upload failed:", up.error.message);
    return { ok: false, code: "err_save_failed" };
  }
  const next: Brand = { ...current, [kind]: ref };
  const ok = await updateSettings({ brand: brandToColumn(next) }, by);
  if (!ok) {
    await storage.remove([path]);
    return { ok: false, code: "err_save_failed" };
  }
  if (old) await storage.remove([brandImagePath(kind, old)]);
  return { ok: true, version: ref.version };
}

export async function resetBrandImage(kind: BrandImageKind, by: string): Promise<boolean> {
  const current = parseBrand((await loadSettings({ fresh: true })).brand);
  const old = kind === "logo" ? current.logo : current.favicon;
  if (!old) return true;
  const ok = await updateSettings({ brand: brandToColumn({ ...current, [kind]: null }) }, by);
  if (ok) await supabaseAdmin().storage.from(BRAND_BUCKET).remove([brandImagePath(kind, old)]);
  return ok;
}
