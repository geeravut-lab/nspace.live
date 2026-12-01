"use server";

import { trackUsage } from "@/lib/usage/server";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseServer } from "@/lib/supabase/server";
import { featureEnabled } from "@/lib/flags/server";
import { piiConfigured } from "@/lib/crypto/pii";
import { deleteBuyerProfile, saveBuyerProfile } from "@/lib/fengshui/profile";
import { profileSchema } from "@/lib/fengshui/profile-schema";
import { TERMS_VERSION } from "@/lib/legal/versions";

export type MatchResult = { ok: true } | { ok: false; code: string };

async function needUser() {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  return user;
}
function fail(e: unknown): { ok: false; code: string } {
  const m = (e as Error)?.message ?? "";
  if (m.startsWith("err_")) return { ok: false, code: m };
  console.error("[match action] failed:", m);
  return { ok: false, code: "err_unknown" };
}

/** บันทึกโปรไฟล์ผู้ซื้อ (เข้ารหัส) — ต้องยินยอม PDPA ก่อน และบันทึกความยินยอมแบบ append-only */
export async function saveBuyerProfileAction(raw: unknown, consent: boolean): Promise<MatchResult> {
  try {
    const user = await needUser();
    if (!(await featureEnabled("feng_shui"))) return { ok: false, code: "err_feature_off" };
    if (!piiConfigured()) return { ok: false, code: "err_pii_not_configured" };
    if (consent !== true) return { ok: false, code: "err_consent_required" };
    const parsed = profileSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "err_profile_invalid" };
    const r = await (await supabaseServer()).rpc("record_consent", { p_purpose: "feng_shui_profile", p_version: TERMS_VERSION, p_granted: true });
    if (r.error) throw r.error;
    await saveBuyerProfile(user.id, parsed.data);
    await audit({ by: user.id, role: "customer", action: "fengshui.profile_save", entity: "buyer_profiles", entityId: user.id, detail: { members: parsed.data.members.length } });
    revalidatePath("/match");
    revalidatePath("/search");
    void trackUsage({ kind: "tool", key: "match_profile" }, user.id);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ลบโปรไฟล์ + ถอนความยินยอม (ลบจริง ไม่ใช่ซ่อน) */
export async function deleteBuyerProfileAction(): Promise<MatchResult> {
  try {
    const user = await needUser();
    await deleteBuyerProfile(user.id);
    const r = await (await supabaseServer()).rpc("record_consent", { p_purpose: "feng_shui_profile", p_version: TERMS_VERSION, p_granted: false });
    if (r.error) throw r.error;
    await audit({ by: user.id, role: "customer", action: "fengshui.profile_delete", entity: "buyer_profiles", entityId: user.id });
    revalidatePath("/match");
    revalidatePath("/search");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
