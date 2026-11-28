import "server-only";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";
import { cleanTag, type ProductEvent } from "./events";

type G = typeof globalThis & { __nsActive?: Map<string, string> };

/** เรียกหลังงานสำเร็จ — ไม่เคย throw ไม่บล็อกงานของผู้ใช้ (ซ้ำ = ปกติ ไม่ log) */
export async function trackEvent(event: ProductEvent, userId: string | null, detail?: string): Promise<void> {
  try {
    if (!hasAdminEnv()) return;
    if ((event === "active" || event === "signup") && userId) {
      const day = new Date().toISOString().slice(0, 10);
      const g = globalThis as G;
      const map = (g.__nsActive ??= new Map<string, string>());
      const k = `${event}:${userId}`;
      if (map.get(k) === day) return;
      if (map.size > 5000) map.clear();
      map.set(k, day);
    }
    const { error } = await supabaseAdmin().from("product_events").insert({ event, user_id: userId, detail: cleanTag(detail) });
    if (error && error.code !== "23505" && error.code !== "23503") console.error("[analytics]", error.code);
  } catch (e) {
    console.error("[analytics] failed:", (e as { message?: string })?.message);
  }
}
