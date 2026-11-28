"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isEmail } from "@/lib/auth/password";
import type { ActionResult } from "./admin";

function mapRpcError(message: string): string {
  if (/owner account is protected/i.test(message)) return "err_admin_protected";
  if (/cannot revoke self/i.test(message)) return "err_admin_self";
  if (/last admin/i.test(message)) return "err_admin_last";
  if (/not admin/i.test(message)) return "err_not_admin";
  return "err_unknown";
}

function fail(e: unknown): ActionResult {
  const m = (e as Error)?.message ?? "";
  if (m.startsWith("err_")) return { ok: false, code: m };
  console.error("[admin-users] failed:", m);
  return { ok: false, code: "err_unknown" };
}

/** ให้สิทธิ์แอดมิน — ฟังก์ชัน SQL ตรวจซ้ำว่าคนทำเป็นแอดมิน */
export async function grantAdminAction(email: string): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    const e = String(email ?? "").trim().toLowerCase();
    if (!isEmail(e)) return { ok: false, code: "err_email_invalid" };
    const admin = supabaseAdmin();
    const found = await admin.rpc("user_id_by_email", { p_email: e });
    if (found.error) throw found.error;
    if (!found.data) return { ok: false, code: "err_user_not_found" };
    const r = await admin.rpc("grant_admin", { actor: me.id, target: found.data });
    if (r.error) return { ok: false, code: mapRpcError(r.error.message) };
    await audit({ by: me.id, role: "admin", action: "admin.grant", entity: "admins", entityId: String(found.data) });
    revalidatePath("/admin/admins");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeAdminAction(targetId: string): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(String(targetId))) return { ok: false, code: "err_unknown" };
    const r = await supabaseAdmin().rpc("revoke_admin", { actor: me.id, target: targetId });
    if (r.error) return { ok: false, code: mapRpcError(r.error.message) };
    await audit({ by: me.id, role: "admin", action: "admin.revoke", entity: "admins", entityId: targetId });
    revalidatePath("/admin/admins");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ระงับ/คืนสิทธิ์ผู้ใช้: ban ที่ auth + ตัด session ในฐานข้อมูล (ฟังก์ชัน SQL ตรวจว่าเป็นแอดมิน ห้ามระงับแอดมิน/ตัวเอง) */
export async function setSuspendedAction(userId: string, on: boolean, reason?: string): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(String(userId))) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const r = await admin.rpc("admin_set_suspended", { actor: me.id, target: userId, p_on: Boolean(on), p_reason: (reason ?? "").slice(0, 200) || null });
    if (r.error) {
      if (/cannot suspend (self|admin)/i.test(r.error.message)) return { ok: false, code: "err_user_protected" };
      if (/no such user/i.test(r.error.message)) return { ok: false, code: "err_user_not_found" };
      throw r.error;
    }
    const ban = await admin.auth.admin.updateUserById(userId, { ban_duration: on ? "876000h" : "none" });
    if (ban.error) throw ban.error;
    await audit({ by: me.id, role: "admin", action: on ? "user.suspend" : "user.restore", entity: "profiles", entityId: userId });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ให้/ถอนบทบาทเจ้าหน้าที่ (staff) */
export async function setStaffAction(userId: string, on: boolean): Promise<ActionResult> {
  try {
    const me = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(String(userId))) return { ok: false, code: "err_unknown" };
    const r = await supabaseAdmin().rpc("admin_set_staff", { actor: me.id, target: userId, p_on: Boolean(on) });
    if (r.error) {
      if (/no such user/i.test(r.error.message)) return { ok: false, code: "err_user_not_found" };
      throw r.error;
    }
    await audit({ by: me.id, role: "admin", action: on ? "user.staff_grant" : "user.staff_revoke", entity: "profiles", entityId: userId });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (e) { return fail(e); }
}
