"use server";

import { cookies } from "next/headers";
import { isLang, type Lang } from "@/lib/i18n/dict";
import { LANG_COOKIE } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";

/** ภาษาเก็บทั้งใน cookie (render ถูกตั้งแต่แรก) และในโปรไฟล์ (ตามผู้ใช้ไปทุกเครื่อง) */
export async function setLangAction(lang: Lang): Promise<{ ok: boolean }> {
  if (!isLang(lang)) return { ok: false };
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const user = await getUser();
  if (user) {
    const { error } = await (await supabaseServer()).from("profiles").update({ lang }).eq("id", user.id).select("id");
    if (error) console.error("[prefs] profile lang failed:", error.code);
  }
  return { ok: true };
}
