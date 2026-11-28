"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clearSettingsCache } from "@/lib/settings/server";
import type { ActionResult } from "./admin";

type PurgeResult = { ok: true; rows: number } | { ok: false; code: string };
const fail = (e: unknown): ActionResult => { const m = (e as Error)?.message ?? ""; return { ok: false, code: m.startsWith("err_") ? m : "err_unknown" }; };

/** สวิตช์หลัก + ติ๊กเลือกกลุ่ม event ที่จะ "เก็บ" (กลุ่มที่ไม่ติ๊ก = ปิดการเก็บ; กลุ่ม audit เก็บเสมอ) */
export async function saveAuditSwitchesAction(enabled: boolean, keepGroups: string[], allGroups: string[]): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    const all = [...new Set((allGroups ?? []).filter((g) => /^[a-z][a-z0-9_]{0,39}$/.test(g) && g !== "audit"))].slice(0, 80);
    const keep = new Set((keepGroups ?? []).filter((g) => all.includes(g)));
    const off = all.filter((g) => !keep.has(g));
    const sb = supabaseAdmin();
    const cur = await sb.from("platform_settings").select("audit_off_groups").eq("id", 1).single();
    if (cur.error) throw cur.error;
    // กลุ่มที่เคยปิดไว้แต่ไม่อยู่ในรายการที่หน้าจอส่งมา → คงสถานะเดิม (ไม่เปิดเอง)
    const prevOff = String(cur.data?.audit_off_groups ?? "").split(",").filter(Boolean);
    const merged = [...new Set([...off, ...prevOff.filter((g) => !all.includes(g))])];
    const up = await sb.from("platform_settings").update({ audit_enabled: Boolean(enabled), audit_off_groups: merged.join(","), updated_by: me.id }).eq("id", 1).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("audit_switch_failed");
    clearSettingsCache();
    // การเปลี่ยนสวิตช์ถูกบันทึกเสมอ (กลุ่ม audit)
    await audit({ by: me.id, role: "admin", action: "audit.switches", entity: "platform_settings", entityId: "1", detail: { enabled: Boolean(enabled), off_count: merged.length, off: merged.slice(0, 20) } });
    revalidatePath("/admin/audit");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลบบันทึกที่เก่ากว่า 4 ปีเท่านั้น (ฟังก์ชัน SQL บังคับ) — ต้องพิมพ์คำยืนยัน */
export async function purgeAuditAction(confirm: string): Promise<PurgeResult> {
  try {
    const me = await requireAdmin();
    if (String(confirm ?? "").trim() !== "PURGE") return { ok: false, code: "err_confirm_text" };
    const r = await supabaseAdmin().rpc("admin_purge_audit", { actor: me.id });
    if (r.error) throw r.error;
    revalidatePath("/admin/audit");
    return { ok: true, rows: Number(r.data ?? 0) };
  } catch (e) { return fail(e) as PurgeResult; }
}
