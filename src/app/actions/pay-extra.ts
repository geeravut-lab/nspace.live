"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fail, isUuid, needUser, type Result } from "@/lib/engage/server";
import { isStaffUser } from "@/lib/listings/server";
import { activePlan } from "@/lib/pay/server";

/** Off-market: ซ่อนจากค้นหา/แผนที่เว็บไซต์/ประกาศใกล้เคียง (เปิดได้ด้วยลิงก์) — เฉพาะแพ็กเกจ Pro หรือเจ้าหน้าที่ (ตรวจที่ server) */
export async function setOffMarketAction(listingId: string, on: boolean): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(listingId)) return { ok: false, code: "err_listing_notfound" };
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("id, owner_id, off_market").eq("id", listingId).maybeSingle();
    if (!l || l.owner_id !== user.id) return { ok: false, code: "err_listing_notfound" };
    if (on) {
      const plan = await activePlan(user.id);
      if (!plan?.off_market_allowed && !(await isStaffUser(user.id))) return { ok: false, code: "err_offmarket_plan" };
    }
    const up = await admin.from("listings").update({ off_market: Boolean(on) }).eq("id", listingId).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("offmarket_failed");
    await audit({ by: user.id, role: "owner", action: "listing.off_market", entity: "listings", entityId: listingId, detail: { on: Boolean(on) } });
    revalidatePath("/owner");
    return { ok: true };
  } catch (e) { return fail(e); }
}
