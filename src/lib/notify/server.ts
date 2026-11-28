import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DICTS, type Dict, type Lang } from "@/lib/i18n/dict";
import { safeHref, type Category, type Notice } from "./notice";
import { runLineDelivery } from "@/lib/line/server";

/** ชนิดที่เป็น "เตือน/แนะนำ" (opt-in บน LINE) — ที่เหลือเป็นข้อความบริการ */
export const REMINDER_KINDS = new Set(["viewing_reminder", "listing_freshness", "lead_stale", "new_listing_match", "price_drop", "reverse_offer", "invoice_due", "invoice_overdue"]);
/** ผลที่ผู้ใช้รออยู่ — ใช้ส่วนสำรองโควตา LINE ได้ */
export const URGENT_KINDS = new Set(["viewing_confirmed", "offer_accepted", "offer_countered", "verification_verified", "verification_rejected"]);

const dictOf = (lang: string | null | undefined): Dict => DICTS[(lang === "en" ? "en" : "th") as Lang];
export const noticeTitle = (kind: string, lang: string | null | undefined) => ((dictOf(lang) as Record<string, string>)[`nt_${kind}`] ?? kind);

/**
 * ผู้เขียนแจ้งเตือนมีที่เดียว: กล่องในแอป + คิว LINE จากที่เดียวกัน — ไม่เคย throw (เหตุการณ์เกิดไปแล้ว ข้อความพลาดต้องไม่ทำให้งานหลักล้ม)
 * คืน true = เขียนใหม่; false = เคยบอกแล้ว (dedupe) หรือพลาด
 */
export async function notifyUser(userId: string, n: Partial<Notice> & { kind: string; data?: Record<string, unknown> }): Promise<boolean> {
  try {
    const admin = supabaseAdmin();
    const category: Category = n.category ?? (REMINDER_KINDS.has(n.kind) ? "reminder" : "transactional");
    const href = safeHref(n.href ?? null);
    const ins = await admin.from("notifications").insert({ user_id: userId, kind: n.kind, href, data: n.data ?? {}, dedupe_key: n.dedupeKey ?? null, category }).select("id");
    if (ins.error?.code === "23505") return false; // บอกไปแล้ว
    if (ins.error) throw ins.error;

    const [{ data: link }, { data: prefs }, { data: line }, { data: prof }] = await Promise.all([
      admin.from("line_links").select("status").eq("user_id", userId).maybeSingle(),
      admin.from("notification_prefs").select("line_transactional, line_reminders").eq("user_id", userId).maybeSingle(),
      admin.from("line_settings").select("enabled").eq("id", 1).maybeSingle(),
      admin.from("profiles").select("lang").eq("id", userId).maybeSingle(),
    ]);
    if (!line?.enabled || link?.status !== "active") return true;
    const allowed = category === "transactional" ? prefs?.line_transactional !== false : category === "reminder" ? prefs?.line_reminders === true : false;
    if (!allowed) return true;
    const lang = prof?.lang ?? "th";
    const listingTitle = typeof n.data?.title === "string" ? (n.data.title as string) : null;
    const d = dictOf(lang);
    const body = n.body ?? (listingTitle ? `${d.nt_row_listing}: ${listingTitle}` : d.nt_open_app);
    const q = await admin.from("notification_queue").insert({
      user_id: userId, kind: n.kind, title: noticeTitle(n.kind, lang), body, href, image_url: n.imageUrl ?? null, category,
      urgent: n.urgent ?? URGENT_KINDS.has(n.kind), dedupe_key: n.dedupeKey ?? null,
    }).select("id");
    if (q.error && q.error.code !== "23505") throw q.error;
    if (process.env.NOTIFY_LINE_IMMEDIATE === "1" && category === "transactional") {
      try { after(async () => { await runLineDelivery(); }); } catch { /* ไม่มี request ให้เกาะ (เช่นใน tick) → tick ส่งเอง */ }
    }
    return true;
  } catch (e) {
    console.error("[notifyUser] failed:", (e as Error)?.message);
    return false;
  }
}
