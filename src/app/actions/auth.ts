"use server";

import { getUser, ensureOwnerAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { needsRoleSetup } from "@/lib/auth/roles";

/** หลังล็อกอินด้วยอีเมล/สมัคร — บันทึก audit และตรวจสิทธิ์เจ้าของ */
export async function afterSignInAction(method: "password" | "signup"): Promise<void> {
  const user = await getUser();
  if (!user) return;
  await ensureOwnerAdmin(user);
  await audit({ by: user.id, action: method === "signup" ? "auth.sign_up" : "auth.sign_in", entity: "auth", entityId: user.id, detail: { provider: "email" } });
}

/**
 * bootstrap หลัง SSO (ขั้นที่ 5): เรียกตรง ๆ หลัง setSession — ไม่พึ่ง onAuthStateChange
 * ตรวจว่ามีแถวโปรไฟล์ (trigger สร้างให้อยู่แล้ว; สร้างซ้ำเมื่อหาย) และบอกว่าต้องเลือกบทบาทไหม
 */
export async function bootstrapSessionAction(): Promise<{ needsRole: boolean }> {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  const { data, error } = await (await supabaseServer()).from("profiles").select("roles").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (!data) {
    const up = await supabaseAdmin()
      .from("profiles")
      .upsert({ id: user.id, display_name: String(user.user_metadata?.display_name ?? "").slice(0, 80) || null }, { onConflict: "id", ignoreDuplicates: true })
      .select("id");
    if (up.error) throw up.error;
    return { needsRole: true };
  }
  return { needsRole: needsRoleSetup(data.roles) };
}
