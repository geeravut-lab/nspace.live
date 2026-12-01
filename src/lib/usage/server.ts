import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";
import { getUser } from "@/lib/auth/server";
import { isStaffUser } from "@/lib/listings/server";
import { cleanKey, isBot } from "./keys";

type G = typeof globalThis & { __nsStaffCache?: Map<string, { at: number; v: boolean }> };
async function staffCached(userId: string): Promise<boolean> {
  const g = globalThis as G;
  const m = (g.__nsStaffCache ??= new Map());
  const hit = m.get(userId);
  if (hit && Date.now() - hit.at < 120_000) return hit.v;
  const v = await isStaffUser(userId).catch(() => false);
  if (m.size > 2000) m.clear();
  m.set(userId, { at: Date.now(), v });
  return v;
}

export type UsageEvent = { kind: "nav" | "tool" | "search"; key: string; key2?: string | null; key3?: string | null; band?: string | null; n?: number | null };

/**
 * บันทึกการใช้งานแบบไม่ระบุตัวตน — ไม่มี IP/คุกกี้/เนื้อหา; ผู้เยี่ยมชม = user_id ว่าง
 * ไม่นับบอท และไม่นับทีมงาน/แอดมิน (เป็นการใช้งานภายใน ไม่ใช่พฤติกรรมลูกค้า) · ไม่เคย throw
 * คืน true เมื่อบันทึกจริง (ใช้ในเทสต์)
 */
export async function trackUsage(ev: UsageEvent, userIdHint?: string | null, uaHint?: string | null): Promise<boolean> {
  try {
    if (!hasAdminEnv()) return false;
    const key = cleanKey(ev.key);
    if (!key) return false;
    // ใน after() อ่าน headers()/cookies ไม่ได้ — ผู้เรียกต้องส่ง user-agent และ user id มาเอง
    const ua = uaHint !== undefined ? uaHint : (await headers()).get("user-agent");
    if (isBot(ua)) return false;
    const userId = userIdHint === undefined ? ((await getUser())?.id ?? null) : userIdHint;
    if (userId && (await staffCached(userId))) return false;
    const { error } = await supabaseAdmin().from("usage_events").insert({
      kind: ev.kind, key, key2: cleanKey(ev.key2 ?? null), key3: cleanKey(ev.key3 ?? null), band: cleanKey(ev.band ?? null),
      n_results: ev.n != null && Number.isFinite(ev.n) && ev.n >= 0 ? Math.floor(ev.n) : null, user_id: userId,
    });
    if (error) { console.error("[usage]", error.code); return false; }
    return true;
  } catch (e) {
    console.error("[usage] failed:", (e as { message?: string })?.message);
    return false;
  }
}

/** การแสดงทรัพย์ในผลค้นหา (impressions) — รวมต่อทรัพย์ต่อวัน; ไม่นับบอท/ทีมงาน */
export async function trackImpressions(listingIds: string[], userId?: string | null, uaHint?: string | null): Promise<void> {
  try {
    if (!hasAdminEnv() || listingIds.length === 0) return;
    const ua = uaHint !== undefined ? uaHint : (await headers()).get("user-agent");
    if (isBot(ua)) return;
    const uid = userId === undefined ? ((await getUser())?.id ?? null) : userId;
    if (uid && (await staffCached(uid))) return;
    await supabaseAdmin().rpc("bump_listing_impressions", { p_ids: listingIds.slice(0, 60) });
  } catch (e) {
    console.error("[usage] impressions failed:", (e as { message?: string })?.message);
  }
}
