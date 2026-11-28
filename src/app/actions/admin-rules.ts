"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { runTick } from "@/lib/automation/server";

export type RR = { ok: true } | { ok: false; code: string };
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" }; };

/** แอดมินแก้ได้เฉพาะสวิตช์ + ตัวเลขของพารามิเตอร์ที่กฎมีอยู่แล้ว (ตัวเลข 0–10,000 ปัดเป็นจำนวนเต็ม) — ไม่ให้เขียนเงื่อนไขเอง */
export async function saveRuleAction(key: string, enabled: boolean, params: Record<string, unknown>): Promise<RR> {
  try {
    const user = await requireAdmin();
    const admin = supabaseAdmin();
    const { data: row } = await admin.from("automation_rules").select("key, params").eq("key", key).maybeSingle();
    if (!row) return { ok: false, code: "err_unknown" };
    const clean: Record<string, number> = {};
    for (const k of Object.keys((row.params as Record<string, unknown>) ?? {})) {
      const n = Math.round(Number(params?.[k]));
      if (!Number.isFinite(n) || n < 0 || n > 10_000) return { ok: false, code: "err_rule_param" };
      clean[k] = n;
    }
    const up = await admin.from("automation_rules").update({ enabled: Boolean(enabled), params: clean, updated_by: user.id }).eq("key", key).select("key");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("rule_failed");
    await audit({ by: user.id, role: "admin", action: "settings.rule", entity: "automation_rules", entityId: key, detail: { enabled: Boolean(enabled) } });
    revalidatePath("/admin/rules");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** รันรอบ tick ตอนนี้ (กดมือ) — ใช้ทดสอบ/ไล่ตามเมื่อ cron หยุด */
export async function runTickNowAction(): Promise<RR> {
  try {
    const user = await requireAdmin();
    await runTick();
    await audit({ by: user.id, role: "admin", action: "settings.tick_now", entity: "cron_ticks" });
    revalidatePath("/admin/rules");
    return { ok: true };
  } catch (e) { return fail(e); }
}
