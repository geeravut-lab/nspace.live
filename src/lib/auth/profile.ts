import "server-only";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { getUser } from "./server";

export type Profile = {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
  lang: "th" | "en";
  roles: string[];
  activeRole: string | null;
};

/** โปรไฟล์ของผู้ใช้ปัจจุบัน — อ่านผ่าน RLS (เห็นเฉพาะของตัวเอง) */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const { data, error } = await (await supabaseServer())
    .from("profiles")
    .select("id, display_name, avatar_url, lang, roles, active_role")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error("[profile] read failed:", error.code);
    return null;
  }
  return {
    id: data.id,
    displayName: data.display_name,
    avatarUrl: data.avatar_url,
    lang: data.lang === "en" ? "en" : "th",
    roles: data.roles ?? [],
    activeRole: data.active_role,
  };
});
