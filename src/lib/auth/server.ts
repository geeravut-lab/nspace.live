import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";
import { loadSettings } from "@/lib/settings/server";
import { audit } from "@/lib/audit/server";

export const getUser = cache(async (): Promise<User | null> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  try {
    const { data } = await (await supabaseServer()).auth.getUser();
    const u = data.user ?? null;
    // ผู้ใช้ที่ถูกระงับ (ban) ถือเป็นไม่ได้ล็อกอินทันที — ไม่รอ JWT หมดอายุ
    const banned = (u as (User & { banned_until?: string | null }) | null)?.banned_until;
    if (u && banned && new Date(banned).getTime() > Date.now()) return null;
    return u;
  } catch {
    return null;
  }
});

export const isAdminUser = cache(async (userId: string): Promise<boolean> => {
  if (!hasAdminEnv()) return false;
  const { data, error } = await supabaseAdmin().from("admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) console.error("[auth] admin check failed:", error.code);
  return Boolean(data);
});

export const getViewer = cache(async () => {
  const user = await getUser();
  if (!user) return { user: null, isAdmin: false } as const;
  return { user, isAdmin: await isAdminUser(user.id) } as const;
});

/** หน้าแอดมิน: คนอื่นได้ 404 (ไม่บอกว่ามีหน้านี้) */
export async function requireAdminPage(): Promise<User> {
  const { user, isAdmin } = await getViewer();
  if (!user || !isAdmin) notFound();
  return user;
}

/** บรรทัดแรกของ server action ของแอดมิน */
export async function requireAdmin(): Promise<User> {
  const { user, isAdmin } = await getViewer();
  if (!user) throw new Error("err_not_signed_in");
  if (!isAdmin) throw new Error("err_not_admin");
  return user;
}

/**
 * เจ้าของแพลตฟอร์ม (อีเมลใน platform_settings.owner_emails) ได้สิทธิ์แอดมินอัตโนมัติ
 * เฉพาะเมื่อพิสูจน์อีเมลด้วย Google แล้วเท่านั้น (การสมัครด้วยอีเมลไม่ได้ยืนยันความเป็นเจ้าของ)
 */
export async function ensureOwnerAdmin(user: User): Promise<void> {
  try {
    const email = user.email?.toLowerCase();
    if (!email) return;
    const owners = (await loadSettings()).ownerEmails;
    if (!owners.includes(email)) return;
    const viaGoogle = (user.identities ?? []).some(
      (i) => i.provider === "google" && String(i.identity_data?.email ?? "").toLowerCase() === email && i.identity_data?.email_verified !== false,
    );
    if (!viaGoogle) return;
    if (await isAdminUser(user.id)) return;
    const { data, error } = await supabaseAdmin()
      .from("admins")
      .upsert({ user_id: user.id, granted_by: null }, { onConflict: "user_id" })
      .select("user_id");
    if (error || !data?.length) throw error ?? new Error("no_row");
    await audit({ by: user.id, role: "admin", action: "admin.grant_owner", entity: "admins", entityId: user.id });
  } catch (e) {
    console.error("[auth] ensureOwnerAdmin failed:", (e as Error)?.message);
  }
}
