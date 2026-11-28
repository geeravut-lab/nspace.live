import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { profileSchema, type BuyerProfile } from "./profile-schema";

/** โหลดโปรไฟล์ที่ถอดรหัสแล้ว — ใช้เฉพาะฝั่ง server; ถอดไม่ได้/ข้อมูลเสีย = null (ไม่ throw) */
export async function loadBuyerProfile(userId: string): Promise<BuyerProfile | null> {
  try {
    const { data } = await supabaseAdmin().from("buyer_profiles").select("payload_enc").eq("user_id", userId).maybeSingle();
    if (!data) return null;
    const parsed = profileSchema.safeParse(JSON.parse(decryptPii(data.payload_enc, userId)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveBuyerProfile(userId: string, profile: BuyerProfile): Promise<void> {
  const enc = encryptPii(JSON.stringify(profile), userId);
  const { data, error } = await supabaseAdmin().from("buyer_profiles").upsert({ user_id: userId, payload_enc: enc }, { onConflict: "user_id" }).select("user_id");
  if (error || data?.length !== 1) throw error ?? new Error("profile_save_failed");
}

export async function deleteBuyerProfile(userId: string): Promise<void> {
  const { error } = await supabaseAdmin().from("buyer_profiles").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function hasBuyerProfile(userId: string): Promise<boolean> {
  const { count } = await supabaseAdmin().from("buyer_profiles").select("user_id", { count: "exact", head: true }).eq("user_id", userId);
  return (count ?? 0) > 0;
}
