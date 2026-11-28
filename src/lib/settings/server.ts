import "server-only";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";

// แถวเดียว platform_settings — cache ต่อ server instance 30 วินาที
// อ่านไม่ได้ = ใช้ค่าเริ่มต้น (fallback ต้อง "ทำงานต่อ")
export type PlatformSettings = {
  brand: unknown;
  flags: Record<string, unknown>;
  auditEnabled: boolean;
  auditOffGroups: string[];
  ownerEmails: string[];
  legal: unknown;
  rates: unknown;
};

const EMPTY: PlatformSettings = { brand: {}, flags: {}, auditEnabled: true, auditOffGroups: [], ownerEmails: [], legal: {}, rates: {} };
const TTL_MS = 30_000;
let cache: { at: number; value: PlatformSettings } | null = null;

/**
 * อ่านตั้งค่า — หน้าเว็บใช้ cache 30 วินาทีได้
 * แต่ทุกการ "เขียน" ต้องอ่านสด ({ fresh: true }) เพราะแต่ละ server instance มี cache ของตัวเอง
 * (อ่านค่าเก่าแล้วเขียนทับ = ลบสิ่งที่ instance อื่นเพิ่งบันทึก หรือข้ามงานที่ต้องทำ)
 */
export async function loadSettings(opts?: { fresh?: boolean }): Promise<PlatformSettings> {
  if (!opts?.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  if (!hasAdminEnv()) return EMPTY;
  try {
    const { data, error } = await supabaseAdmin()
      .from("platform_settings")
      .select("brand, flags, audit_enabled, audit_off_groups, owner_emails, legal, rates")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) throw error ?? new Error("settings_row_missing");
    const value: PlatformSettings = {
      brand: data.brand ?? {},
      flags: (data.flags as Record<string, unknown>) ?? {},
      auditEnabled: data.audit_enabled !== false,
      auditOffGroups: String(data.audit_off_groups ?? "").split(",").filter(Boolean),
      ownerEmails: ((data.owner_emails as string[]) ?? []).map((e) => e.toLowerCase()),
      legal: data.legal ?? {},
      rates: data.rates ?? {},
    };
    cache = { at: Date.now(), value };
    return value;
  } catch (e) {
    console.error("[settings] load failed:", (e as Error)?.message);
    if (opts?.fresh) throw new Error("err_save_failed");
    return cache?.value ?? EMPTY;
  }
}

export function clearSettingsCache() {
  cache = null;
}

/** UPDATE แถวเดียวแล้วนับแถว — ไม่เชื่อ error == null */
export async function updateSettings(patch: Record<string, unknown>, by: string | null): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from("platform_settings")
    .update({ ...patch, updated_by: by })
    .eq("id", 1)
    .select("id");
  clearSettingsCache();
  if (error) {
    console.error("[settings] update failed:", error.code, error.message);
    return false;
  }
  return (data?.length ?? 0) === 1;
}
