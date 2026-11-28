"use server";

import { getUser, ensureOwnerAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";

/** หลังล็อกอินด้วยอีเมล/สมัคร — บันทึก audit และตรวจสิทธิ์เจ้าของ */
export async function afterSignInAction(method: "password" | "signup"): Promise<void> {
  const user = await getUser();
  if (!user) return;
  await ensureOwnerAdmin(user);
  await audit({ by: user.id, action: method === "signup" ? "auth.sign_up" : "auth.sign_in", entity: "auth", entityId: user.id, detail: { provider: "email" } });
}
