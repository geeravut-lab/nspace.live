import "server-only";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isStaffUser, UUID_RE } from "@/lib/listings/server";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; code: string };

export async function needUser() {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  return user;
}
export async function needStaff() {
  const user = await needUser();
  if (!(await isStaffUser(user.id))) throw new Error("err_forbidden");
  return user;
}
export function fail(e: unknown): { ok: false; code: string } {
  const m = (e as Error)?.message ?? "";
  if (m.startsWith("err_")) return { ok: false, code: m };
  console.error("[engage] failed:", (e as { code?: string })?.code, m);
  return { ok: false, code: "err_unknown" };
}
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID_RE.test(s);
export const cleanText = (s: unknown, max: number): string | null => {
  if (typeof s !== "string") return null;
  const t = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  return t === "" || t.length > max || /[<>]/.test(t) ? null : t;
};

export type PublicListing = { id: string; owner_id: string; slug: string; status: string; title_th: string | null; title_en: string | null };
/** ประกาศที่เปิดรับติดต่อ: เผยแพร่/จอง เท่านั้น (ขายแล้ว/เช่าแล้ว/ฉบับร่าง = ไม่รับ) */
export async function contactableListing(id: string): Promise<PublicListing> {
  if (!isUuid(id)) throw new Error("err_listing_notfound");
  const { data } = await supabaseAdmin().from("listings").select("id, owner_id, slug, status, title_th, title_en, deleted_at").eq("id", id).maybeSingle();
  if (!data || data.deleted_at || !["published", "reserved"].includes(data.status)) throw new Error("err_listing_notfound");
  return data as PublicListing;
}

/** แจ้งเตือนในแอป (ไม่ throw — แจ้งพลาดต้องไม่ทำให้งานหลักล้ม) */
export async function notify(userId: string, kind: string, href: string | null, data: Record<string, unknown> = {}): Promise<void> {
  try {
    await supabaseAdmin().from("notifications").insert({ user_id: userId, kind, href, data });
  } catch (e) {
    console.error("[notify] failed:", (e as Error)?.message);
  }
}

const ORDER = ["new", "contacted", "viewing", "offer", "won", "lost"] as const;
export type LeadStage = (typeof ORDER)[number];
export const LEAD_STAGES = ORDER;

/** สร้าง/อัปเดตลีดของเจ้าของ — ไม่ถอยขั้นเอง (ลีดที่ 'offer' ไม่กลับไป 'viewing' เพราะมีนัดชมใหม่) */
export async function upsertLead(listingId: string, ownerId: string, buyerId: string, source: "chat" | "viewing" | "offer", stage?: LeadStage): Promise<void> {
  const admin = supabaseAdmin();
  const { data: ex } = await admin.from("leads").select("id, stage").eq("listing_id", listingId).eq("buyer_id", buyerId).maybeSingle();
  if (!ex) {
    await admin.from("leads").insert({ listing_id: listingId, owner_id: ownerId, buyer_id: buyerId, source, stage: stage ?? "new" });
    return;
  }
  if (stage && ORDER.indexOf(stage) > ORDER.indexOf(ex.stage as LeadStage) && !["won", "lost"].includes(ex.stage)) {
    await admin.from("leads").update({ stage }).eq("id", ex.id);
  }
}
