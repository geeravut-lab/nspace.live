"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { authMethods } from "@/lib/auth/profile-methods";
import { audit } from "@/lib/audit/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadSettings } from "@/lib/settings/server";
import { parseRoleChoice, isSelfRole } from "@/lib/auth/roles";
import { isEmail, passwordProblem } from "@/lib/auth/password";
import { CONSENT_PURPOSES, PRIVACY_VERSION, TERMS_VERSION, type ConsentPurpose } from "@/lib/legal/versions";
import { LANG_COOKIE } from "@/lib/i18n/server";
import { deleteBuyerProfile, loadBuyerProfile } from "@/lib/fengshui/profile";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; code: string };

async function needUser() {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  return user;
}

/** ออกจากระบบทุกเครื่องยกเว้นเครื่องนี้ — ระบุ "เครื่องนี้" จาก JWT ของ session ปัจจุบันตรง ๆ (ไม่สร้าง session ใหม่) */
async function revokeOtherSessions(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  const r = await supabaseAdmin().auth.admin.signOut(token, "others");
  if (r.error) console.error("[account] revoke others failed:", r.error.message);
}

function fail(e: unknown): { ok: false; code: string } {
  const m = (e as Error)?.message ?? "";
  if (m.startsWith("err_")) return { ok: false, code: m };
  console.error("[account action] failed:", (e as { code?: string })?.code, m);
  return { ok: false, code: "err_unknown" };
}

/** เลือกบทบาทครั้งแรก + ยอมรับข้อกำหนด/นโยบาย (PDPA) — บังคับที่ฐานข้อมูลด้วย RPC set_my_roles */
export async function chooseRolesAction(input: { roles: string[]; active?: string; acceptTerms: boolean; marketing: boolean }): Promise<ActionResult> {
  try {
    const user = await needUser();
    const choice = parseRoleChoice(input.roles, input.active);
    if (!choice) return { ok: false, code: "err_role_choose" };
    if (input.acceptTerms !== true) return { ok: false, code: "err_consent_required" };
    const sb = await supabaseServer();
    const r = await sb.rpc("set_my_roles", { p_roles: choice.roles, p_active: choice.active });
    if (r.error) {
      if (/already set/i.test(r.error.message)) return { ok: false, code: "err_role_already" };
      console.error("[account] set_my_roles failed:", r.error.code, r.error.message);
      return { ok: false, code: "err_role_failed" };
    }
    for (const [purpose, version, granted] of [
      ["terms", TERMS_VERSION, true],
      ["privacy", PRIVACY_VERSION, true],
      ...(input.marketing ? ([["marketing", TERMS_VERSION, true]] as const) : []),
    ] as const) {
      const c = await sb.rpc("record_consent", { p_purpose: purpose, p_version: version, p_granted: granted });
      if (c.error) throw c.error;
    }
    await audit({ by: user.id, action: "auth.role_set", entity: "profiles", entityId: user.id, detail: { roles: choice.roles, active: choice.active } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addRoleAction(role: string): Promise<ActionResult> {
  try {
    const user = await needUser();
    if (!isSelfRole(role)) return { ok: false, code: "err_role_failed" };
    const r = await (await supabaseServer()).rpc("add_my_role", { p_role: role });
    if (r.error) return { ok: false, code: "err_role_failed" };
    await audit({ by: user.id, action: "auth.role_add", entity: "profiles", entityId: user.id, detail: { role } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function switchRoleAction(role: string): Promise<ActionResult> {
  try {
    const user = await needUser();
    const r = await (await supabaseServer()).rpc("switch_my_active_role", { p_role: role });
    if (r.error) return { ok: false, code: "err_role_failed" };
    await audit({ by: user.id, action: "auth.role_switch", entity: "profiles", entityId: user.id, detail: { role } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveProfileAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await needUser();
    const name = String(fd.get("displayName") ?? "").trim();
    if (name.length > 80 || /[<>\u0000-\u001f]/.test(name)) return { ok: false, code: "err_brand_name" };
    const { data, error } = await (await supabaseServer()).from("profiles").update({ display_name: name || null }).eq("id", user.id).select("id");
    if (error || data?.length !== 1) return { ok: false, code: "err_save_failed" };
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** เปลี่ยนรหัสผ่าน: พิสูจน์รหัสปัจจุบันด้วยการ sign-in ซ้ำ → updateUser → ออกจากระบบเครื่องอื่น → audit */
export async function changePasswordAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await needUser();
    if (!authMethods(user).includes("email") || !user.email) return { ok: false, code: "err_password_unavailable" };
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    const problem = passwordProblem({ current, next, confirm, requireCurrent: true });
    if (problem) return { ok: false, code: problem };
    // พิสูจน์รหัสปัจจุบันด้วย client "ใช้ครั้งเดียว" (ไม่แตะ cookie ของเครื่องนี้) แล้วเพิกถอน session ชั่วคราวนั้นทันที
    // — ถ้าทำผ่าน client ของผู้ใช้ จะเกิด session ใหม่ แล้ว signOut('others') อาจเพิกถอน session ใหม่แทน session เดิม → ผู้ใช้หลุดจากเครื่องนี้
    const proofClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const proof = await proofClient.auth.signInWithPassword({ email: user.email, password: current });
    if (proof.error) return { ok: false, code: "err_password_current_wrong" };
    await proofClient.auth.signOut({ scope: "local" });
    const sb = await supabaseServer();
    const up = await sb.auth.updateUser({ password: next });
    if (up.error) {
      if (/weak|short|at least/i.test(up.error.message)) return { ok: false, code: "err_weak_password" };
      if (/different|same/i.test(up.error.message)) return { ok: false, code: "err_password_same" };
      throw up.error;
    }
    await revokeOtherSessions(sb);
    await audit({ by: user.id, action: "auth.password_change", entity: "auth", entityId: user.id });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ลืมรหัสผ่าน — ตอบเหมือนกันเสมอ (ไม่บอกว่าอีเมลนี้มีบัญชีหรือไม่) */
export async function requestPasswordResetAction(email: string, origin: string): Promise<ActionResult> {
  try {
    const e = String(email ?? "").trim().toLowerCase();
    if (!isEmail(e)) return { ok: false, code: "err_email_invalid" };
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? origin;
    const r = await (await supabaseServer()).auth.resetPasswordForEmail(e, { redirectTo: `${site}/auth/callback?next=${encodeURIComponent("/reset-password")}` });
    if (r.error) console.error("[account] reset request failed:", r.error.code, r.error.message);
    return { ok: true };
  } catch (e) {
    console.error("[account] reset request error:", (e as Error)?.message);
    return { ok: true };
  }
}

/** ตั้งรหัสผ่านใหม่หลังกดลิงก์ในอีเมล (มี session จากลิงก์กู้คืน) */
export async function resetPasswordAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await needUser();
    const next = String(fd.get("next") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    const problem = passwordProblem({ next, confirm, requireCurrent: false });
    if (problem) return { ok: false, code: problem };
    const sb = await supabaseServer();
    const up = await sb.auth.updateUser({ password: next });
    if (up.error) {
      if (/weak|short|at least/i.test(up.error.message)) return { ok: false, code: "err_weak_password" };
      throw up.error;
    }
    await revokeOtherSessions(sb);
    await audit({ by: user.id, action: "auth.password_reset", entity: "auth", entityId: user.id });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setConsentAction(purpose: string, granted: boolean): Promise<ActionResult> {
  try {
    const user = await needUser();
    if (!(CONSENT_PURPOSES as readonly string[]).includes(purpose) || purpose === "terms" || purpose === "privacy") return { ok: false, code: "err_unknown" };
    const r = await (await supabaseServer()).rpc("record_consent", { p_purpose: purpose as ConsentPurpose, p_version: TERMS_VERSION, p_granted: Boolean(granted) });
    if (r.error) throw r.error;
    // ถอนความยินยอมฮวงจุ้ย = ลบโปรไฟล์ที่เข้ารหัสไว้จริง (PDPA)
    if (purpose === "feng_shui_profile" && !granted) await deleteBuyerProfile(user.id);
    await audit({ by: user.id, action: "auth.consent", entity: "consents", entityId: user.id, detail: { purpose, granted: Boolean(granted) } });
    revalidatePath("/account/privacy");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ส่งออกข้อมูลของฉัน (PDPA) — ข้อมูลของผู้ใช้คนนี้เท่านั้น */
export async function exportMyDataAction(): Promise<ActionResult<{ json: string; filename: string }>> {
  try {
    const user = await needUser();
    const sb = await supabaseServer();
    const [profile, consents] = await Promise.all([
      sb.from("profiles").select("id, display_name, avatar_url, lang, roles, active_role, created_at, updated_at").eq("id", user.id).maybeSingle(),
      sb.from("consents").select("purpose, version, granted, at").eq("user_id", user.id).order("at", { ascending: true }),
    ]);
    if (profile.error || consents.error) throw profile.error ?? consents.error;
    const data = {
      exportedAt: new Date().toISOString(),
      account: { id: user.id, email: user.email ?? null, createdAt: user.created_at, signInMethods: authMethods(user) },
      profile: profile.data,
      consents: consents.data,
      fengShuiProfile: await loadBuyerProfile(user.id),
    };
    await audit({ by: user.id, action: "auth.data_export", entity: "auth", entityId: user.id });
    return { ok: true, json: JSON.stringify(data, null, 2), filename: `nspace-my-data-${new Date().toISOString().slice(0, 10)}.json` };
  } catch (e) {
    return fail(e);
  }
}

/** ลบบัญชีถาวร — ป้องกันบัญชีเจ้าของระบบและแอดมินคนสุดท้าย */
export async function deleteMyAccountAction(confirmText: string): Promise<ActionResult> {
  try {
    const user = await needUser();
    if (String(confirmText ?? "").trim() !== "DELETE") return { ok: false, code: "err_delete_confirm" };
    const admin = supabaseAdmin();
    if (await isAdminUser(user.id)) {
      const owners = (await loadSettings({ fresh: true })).ownerEmails;
      const { count } = await admin.from("admins").select("user_id", { count: "exact", head: true });
      if ((user.email && owners.includes(user.email.toLowerCase())) || (count ?? 0) <= 1) return { ok: false, code: "err_delete_protected" };
    }
    // ดีล/ค่านายหน้า (13-F) เป็นหลักฐานทางบัญชี-กฎหมาย: มีดีลค้างอยู่ = ลบบัญชีเองไม่ได้ (ติดต่อแอดมิน)
    const { count: dealCount } = await admin.from("deals").select("id", { count: "exact", head: true }).or(`owner_id.eq.${user.id},buyer_id.eq.${user.id}`);
    if ((dealCount ?? 0) > 0) return { ok: false, code: "err_delete_deals" };
    await audit({ by: user.id, action: "auth.account_delete", entity: "auth", entityId: user.id });
    const del = await admin.auth.admin.deleteUser(user.id);
    if (del.error) throw del.error;
    const sb = await supabaseServer();
    await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
    (await cookies()).delete(LANG_COOKIE);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
