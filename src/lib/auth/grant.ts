import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Role } from "./roles";

/**
 * ให้/ถอนบทบาทที่ต้องอนุมัติ (agent, expert) ด้วย service role ฝั่ง server เท่านั้น — ผู้ใช้เลือกเองไม่ได้ (trigger profiles_guard_roles กันไว้)
 * ถอนแล้วไม่เหลือบทบาท → ให้เป็น customer (กันผู้ใช้ติดหน้าเลือกบทบาทซ้ำ) และแก้ active_role ที่ชี้บทบาทที่ถอน
 * คืน true เมื่อแถวถูกอัปเดตจริง (นับแถวตามกฎ)
 */
export async function setGrantedRole(userId: string, role: Extract<Role, "agent" | "expert" | "provider">, on: boolean): Promise<boolean> {
  const admin = supabaseAdmin();
  const { data: p, error } = await admin.from("profiles").select("roles, active_role").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (!p) return false;
  const cur: string[] = p.roles ?? [];
  if (on === cur.includes(role)) return true;
  let roles = on ? [...cur, role] : cur.filter((r) => r !== role);
  if (roles.length === 0) roles = ["customer"];
  const active = !on && p.active_role === role ? roles[0] : p.active_role ?? (cur.length === 0 ? null : roles[0]);
  const up = await admin.from("profiles").update({ roles, active_role: active }).eq("id", userId).select("id");
  if (up.error) throw up.error;
  return up.data?.length === 1;
}
