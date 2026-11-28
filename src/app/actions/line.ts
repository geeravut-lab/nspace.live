"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { disconnectLine, startLineLink } from "@/lib/line/server";

export type R<T = object> = ({ ok: true } & T) | { ok: false; code: string };
async function needUser() {
  const u = await getUser();
  if (!u) throw new Error("err_not_signed_in");
  return u;
}
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; if (m?.startsWith("err_")) return { ok: false, code: m }; console.error("[line action]", m); return { ok: false, code: "err_unknown" }; };

/** ออกรหัสผูก LINE — รหัสจริงแสดงครั้งเดียวบนหน้าจอ (ฐานข้อมูลเก็บแค่ HMAC) */
export async function startLineLinkAction(): Promise<R<{ code: string; basicId: string | null; expiresAt: string }>> {
  try {
    const u = await needUser();
    const r = await startLineLink(u.id);
    if (!r.ok) return r;
    revalidatePath("/account/line");
    return { ok: true, code: r.code, basicId: r.basicId, expiresAt: r.expiresAt };
  } catch (e) { return fail(e); }
}
/** ขั้นที่ 4 ของหน้าผูก LINE: ตรวจสถานะการผูก (หน้าจอเรียกทุก 3 วินาที) */
export async function lineStatusAction(): Promise<R<{ status: "pending" | "active" | "stopped" | null }>> {
  try {
    const u = await needUser();
    const { data } = await supabaseAdmin().from("line_links").select("status").eq("user_id", u.id).maybeSingle();
    return { ok: true, status: (data?.status as "pending" | "active" | "stopped" | undefined) ?? null };
  } catch (e) { return fail(e); }
}
export async function disconnectLineAction(): Promise<R> {
  try {
    const u = await needUser();
    if (!(await disconnectLine(u.id))) return { ok: false, code: "err_not_found" };
    revalidatePath("/account/line");
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function saveNotificationPrefsAction(p: { transactional: boolean; reminders: boolean }): Promise<R> {
  try {
    const u = await needUser();
    const { data, error } = await supabaseAdmin().from("notification_prefs").upsert({ user_id: u.id, line_transactional: Boolean(p.transactional), line_reminders: Boolean(p.reminders) }, { onConflict: "user_id" }).select("user_id");
    if (error || data?.length !== 1) throw error ?? new Error("prefs_failed");
    revalidatePath("/account/line");
    return { ok: true };
  } catch (e) { return fail(e); }
}
