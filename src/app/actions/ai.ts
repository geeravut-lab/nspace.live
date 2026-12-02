"use server";

import { trackUsage } from "@/lib/usage/server";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getLang } from "@/lib/i18n/server";
import { isStaffUser, UUID_RE } from "@/lib/listings/server";
import { FLAG_BY_ID } from "@/lib/fengshui/data";
import { aiErrorCode, aiGate, analysisFor, analyzeFloorplan, assistantReply, naturalSearch, screenListing, suggestFromMap, translateText, writeDescription, type AssistantResult } from "@/lib/ai/features";

export type R<T = object> = ({ ok: true } & T) | { ok: false; code: string };
async function needUser() { const u = await getUser(); if (!u) throw new Error("err_not_signed_in"); return u; }
const fail = (e: unknown): { ok: false; code: string } => ({ ok: false, code: aiErrorCode(e) });

export async function askAssistantAction(message: string, history: { role: "user" | "assistant"; text: string }[]): Promise<R<AssistantResult>> {
  try {
    const u = await needUser();
    await aiGate(u.id);
    const h = (Array.isArray(history) ? history : []).filter((x) => x && (x.role === "user" || x.role === "assistant") && typeof x.text === "string").slice(-6);
    const out = { ok: true as const, ...(await assistantReply({ userId: u.id, lang: await getLang(), message: String(message ?? ""), history: h })) };
    void trackUsage({ kind: "tool", key: "ai_assistant" }, u.id);
    return out;
  } catch (e) { return fail(e); }
}

export async function aiAnalysisAction(slug: string): Promise<R<{ text: string; cached: boolean }>> {
  try {
    const u = await needUser();
    const lang = await getLang();
    // ผลที่แคชไว้ไม่เสียโควตา: ตรวจแคชก่อนผ่านด่าน (analysisFor ใช้แคชเอง) — ด่านโควตาเฉพาะเมื่อต้องเรียกโมเดลจริง
    try { const r = { ok: true as const, ...(await analysisFor(slug, lang, u.id)) }; void trackUsage({ kind: "tool", key: "ai_analysis" }, u.id); return r; }
    catch (e) { const m = (e as Error)?.message; if (m === "err_listing_notfound" || m === "err_section_off") throw e; }
    await aiGate(u.id);
    const r = { ok: true as const, ...(await analysisFor(slug, lang, u.id)) };
    void trackUsage({ kind: "tool", key: "ai_analysis" }, u.id);
    return r;
  } catch (e) { return fail(e); }
}

export async function aiWriteDescriptionAction(listingId: string, lang: "th" | "en"): Promise<R<{ text: string }>> {
  try {
    const u = await needUser();
    if (!UUID_RE.test(listingId) || (lang !== "th" && lang !== "en")) return { ok: false, code: "err_unknown" };
    await aiGate(u.id);
    const text = await writeDescription(listingId, u.id, lang);
    void trackUsage({ kind: "tool", key: "ai_write" }, u.id);
    return { ok: true, text };
  } catch (e) { return fail(e); }
}
export async function aiTranslateAction(text: string, to: "th" | "en" | "zh"): Promise<R<{ text: string }>> {
  try {
    const u = await needUser();
    if (to !== "th" && to !== "en" && to !== "zh") return { ok: false, code: "err_unknown" };
    await aiGate(u.id);
    const out = await translateText(String(text ?? ""), to);
    void trackUsage({ kind: "tool", key: "ai_translate" }, u.id);
    return { ok: true, text: out };
  } catch (e) { return fail(e); }
}
export async function aiNaturalSearchAction(text: string): Promise<R<{ query: string }>> {
  try {
    const u = await needUser();
    await aiGate(u.id);
    const q = (await naturalSearch(String(text ?? ""), await getLang())).query;
    void trackUsage({ kind: "tool", key: "ai_nl_search" }, u.id);
    return { ok: true, query: q };
  } catch (e) { return fail(e); }
}

export async function aiFloorplanAction(listingId: string): Promise<R<{ rooms: number; suggestions: number; readable: boolean }>> {
  try {
    const u = await needUser();
    if (!UUID_RE.test(listingId)) return { ok: false, code: "err_unknown" };
    await aiGate(u.id);
    const r = await analyzeFloorplan(listingId, u.id);
    await audit({ by: u.id, role: "owner", action: "fengshui.floorplan", entity: "listings", entityId: listingId, detail: { suggestions: r.suggestions } });
    revalidatePath(`/owner/${listingId}/edit`);
    return { ok: true, ...r };
  } catch (e) { return fail(e); }
}
export async function mapSuggestionsAction(listingId: string): Promise<R<{ count: number }>> {
  try {
    const u = await needUser();
    if (!UUID_RE.test(listingId)) return { ok: false, code: "err_unknown" };
    const count = await suggestFromMap(listingId, u.id);
    revalidatePath(`/owner/${listingId}/edit`);
    return { ok: true, count };
  } catch (e) { return fail(e); }
}

/** เจ้าของยอมรับ/ปฏิเสธข้อเสนอแนะ — สถานะ "รอยืนยัน" จริงในฐานข้อมูลจนกว่าเจ้าของตัดสิน; ยอมรับ = เพิ่ม flag เข้าประกาศ */
export async function decideSuggestionAction(id: string, accept: boolean): Promise<R> {
  try {
    const u = await needUser();
    if (!UUID_RE.test(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: s } = await admin.from("fs_suggestions").select("id, listing_id, flag_id, status").eq("id", id).maybeSingle();
    if (!s || s.status !== "pending" || !FLAG_BY_ID.has(s.flag_id)) return { ok: false, code: "err_unknown" };
    const { data: l } = await admin.from("listings").select("owner_id, fs_flags, status").eq("id", s.listing_id).maybeSingle();
    if (!l || l.owner_id !== u.id) return { ok: false, code: "err_unknown" };
    if (accept) {
      const flags = Array.from(new Set([...(l.fs_flags ?? []), s.flag_id]));
      const up = await admin.from("listings").update({ fs_flags: flags }).eq("id", s.listing_id).select("id");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("flag_failed");
    }
    const r = await admin.from("fs_suggestions").update({ status: accept ? "accepted" : "rejected", decided_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("id");
    if (r.error || r.data?.length !== 1) throw r.error ?? new Error("suggestion_failed");
    await audit({ by: u.id, role: "owner", action: "fengshui.suggestion", entity: "fs_suggestions", entityId: id, detail: { accept, flag: s.flag_id } });
    revalidatePath(`/owner/${s.listing_id}/edit`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ทีมงานสั่งคัดกรองซ้ำ (ไม่ตัดสินแทนคน — เป็นข้อมูลประกอบการตรวจ) */
export async function rescreenListingAction(listingId: string): Promise<R> {
  try {
    const u = await needUser();
    if (!(await isStaffUser(u.id)) || !UUID_RE.test(listingId)) return { ok: false, code: "err_forbidden" };
    await screenListing(listingId);
    await audit({ by: u.id, role: "staff", action: "listing.screen", entity: "listings", entityId: listingId });
    revalidatePath("/admin/listings");
    return { ok: true };
  } catch (e) { return fail(e); }
}
