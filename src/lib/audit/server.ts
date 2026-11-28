import "server-only";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";
import { cleanDetail, isAuditAction } from "./audit";

export type AuditRole = "admin" | "staff" | "agent" | "owner" | "customer" | "system";

/** เรียกหลังงานสำเร็จเท่านั้น — ไม่เคย throw (เขียนพลาด = log) */
export async function audit(e: {
  by: string | null;
  role?: AuditRole;
  action: string;
  entity: string;
  entityId?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  try {
    if (!isAuditAction(e.action)) throw new Error(`bad audit action: ${e.action}`);
    if (!hasAdminEnv()) return;
    const { error } = await supabaseAdmin()
      .from("audit_log")
      .insert({
        actor_id: e.by,
        actor_role: e.role ?? (e.by ? null : "system"),
        action: e.action,
        entity: e.entity.slice(0, 80),
        entity_id: e.entityId ?? null,
        detail: cleanDetail(e.detail),
      });
    if (error) throw error;
  } catch (err) {
    console.error("[audit] write failed:", (err as { message?: string })?.message);
  }
}
