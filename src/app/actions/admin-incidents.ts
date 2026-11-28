"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { ActionResult } from "./admin";

const fail = (e: unknown): ActionResult => { const m = (e as Error)?.message ?? ""; if (m.startsWith("err_")) return { ok: false, code: m }; console.error("[incidents]", m); return { ok: false, code: "err_unknown" }; };
const SEV = ["low", "medium", "high", "critical"];

/** บันทึกเหตุ: ห้ามใส่ข้อมูลส่วนบุคคลในรายละเอียด (ใส่แค่ลักษณะเหตุ/ขอบเขต/จำนวนโดยประมาณ) */
export async function createIncidentAction(i: { title: string; severity: string; summary?: string; affected?: number | null; detectedAt?: string }): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    const title = String(i.title ?? "").trim();
    if (title.length < 3 || title.length > 120 || /[<>]/.test(title) || !SEV.includes(i.severity)) return { ok: false, code: "err_incident_invalid" };
    const summary = i.summary ? String(i.summary).slice(0, 1500) : null;
    if (summary && /[<>]/.test(summary)) return { ok: false, code: "err_incident_invalid" };
    const at = i.detectedAt ? new Date(i.detectedAt) : new Date();
    if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 3600_000) return { ok: false, code: "err_incident_invalid" };
    const ins = await supabaseAdmin().from("security_incidents").insert({ title, severity: i.severity, summary, affected_estimate: i.affected != null && Number.isFinite(i.affected) && i.affected >= 0 ? Math.floor(i.affected) : null, detected_at: at.toISOString(), created_by: me.id }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("incident_failed");
    await audit({ by: me.id, role: "admin", action: "security.incident_create", entity: "security_incidents", entityId: ins.data[0].id, detail: { severity: i.severity } });
    revalidatePath("/admin/incidents");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateIncidentAction(id: string, step: "contained" | "pdpc_notified" | "subjects_notified" | "closed"): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, code: "err_unknown" };
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = step === "contained" ? { status: "contained" } : step === "pdpc_notified" ? { pdpc_notified_at: now } : step === "subjects_notified" ? { subjects_notified_at: now } : { status: "closed", closed_at: now };
    const up = await supabaseAdmin().from("security_incidents").update(patch).eq("id", id).neq("status", "closed").select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_incident_closed" };
    await audit({ by: me.id, role: "admin", action: "security.incident_update", entity: "security_incidents", entityId: id, detail: { step } });
    revalidatePath("/admin/incidents");
    return { ok: true };
  } catch (e) { return fail(e); }
}
