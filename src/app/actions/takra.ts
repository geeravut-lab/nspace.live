"use server";

import { revalidatePath } from "next/cache";
import { getUser, requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { embedProblem } from "@/lib/takra/embed";
import { saveTakra } from "@/lib/takra/server";
import { notifyUser } from "@/lib/notify/server";
import { isStaffUser, UUID_RE } from "@/lib/listings/server";
import { cleanText } from "@/lib/engage/server";

export type R = { ok: true } | { ok: false; code: string };
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" }; };

export async function saveTakraAction(i: { mode: string; embedUrl: string; apiBase: string; apiKey?: string; clearKey?: boolean; fallbackAssistant: boolean }): Promise<R> {
  try {
    const user = await requireAdmin();
    if (!["off", "embed", "api"].includes(i.mode)) return { ok: false, code: "err_unknown" };
    const embed = i.embedUrl.trim(), api = i.apiBase.trim();
    if (embed) { const p = embedProblem(embed); if (p) return { ok: false, code: p }; }
    if (api) { const p = embedProblem(api, [(() => { try { return new URL(api).hostname; } catch { return ""; } })()]); if (p) return { ok: false, code: "err_embed_invalid" }; }
    if (i.mode === "embed" && !embed) return { ok: false, code: "err_embed_invalid" };
    if (i.mode === "api" && !api) return { ok: false, code: "err_embed_invalid" };
    const key = (i.apiKey ?? "").trim();
    if (key && (!piiConfigured() || key.length > 300 || /\s/.test(key))) return { ok: false, code: piiConfigured() ? "err_unknown" : "err_pii_not_configured" };
    await saveTakra({ mode: i.mode, embedUrl: embed || null, apiBase: api || null, apiKey: key || undefined, clearKey: i.clearKey, fallbackAssistant: Boolean(i.fallbackAssistant) });
    await audit({ by: user.id, role: "admin", action: "settings.takra", entity: "takra_settings", entityId: "1", detail: { mode: i.mode, key_changed: Boolean(key) || Boolean(i.clearKey) } });
    revalidatePath("/admin/avatar");
    revalidatePath("/live");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** เจ้าของ/ทีมงานจัดตารางไลฟ์ของทรัพย์ที่เผยแพร่แล้ว → แจ้งผู้ที่บันทึกทรัพย์ไว้ */
export async function scheduleLiveAction(i: { listingId: string; title: string; startsAt: string; platform: string; url: string }): Promise<R> {
  try {
    const user = await getUser();
    if (!user) return { ok: false, code: "err_not_signed_in" };
    if (!UUID_RE.test(i.listingId) || !["inapp", "tiktok", "line", "facebook"].includes(i.platform)) return { ok: false, code: "err_unknown" };
    const title = cleanText(i.title, 140);
    const at = new Date(i.startsAt);
    const ms = at.getTime() - Date.now();
    if (!title || !Number.isFinite(ms) || ms < 600_000 || ms > 90 * 86_400_000) return { ok: false, code: "err_viewing_time" };
    const url = i.url.trim();
    if (url && !/^https:\/\/[^\s<>]{4,280}$/.test(url)) return { ok: false, code: "err_viewing_video_url" };
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("id, owner_id, slug, status, title_th, title_en").eq("id", i.listingId).maybeSingle();
    if (!l || l.status !== "published" || (l.owner_id !== user.id && !(await isStaffUser(user.id)))) return { ok: false, code: "err_listing_notfound" };
    if (i.platform !== "inapp" && !url) return { ok: false, code: "err_viewing_video_url" };
    const ins = await admin.from("live_sessions").insert({ listing_id: l.id, host_id: user.id, title, starts_at: at.toISOString(), platform: i.platform, url: url || null }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("live_failed");
    const { data: favs } = await admin.from("favorites").select("user_id").eq("listing_id", l.id).limit(200);
    for (const f of favs ?? []) await notifyUser(f.user_id, { kind: "live_scheduled", href: "/live", data: { title: l.title_th || l.title_en || l.slug }, dedupeKey: `live:${ins.data[0].id}` });
    await audit({ by: user.id, action: "listing.live_schedule", entity: "live_sessions", entityId: ins.data[0].id, detail: { listing: l.id, platform: i.platform } });
    revalidatePath("/live");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function cancelLiveAction(id: string): Promise<R> {
  try {
    const user = await getUser();
    if (!user || !UUID_RE.test(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: s } = await admin.from("live_sessions").select("host_id").eq("id", id).maybeSingle();
    if (!s || (s.host_id !== user.id && !(await isStaffUser(user.id)))) return { ok: false, code: "err_unknown" };
    const up = await admin.from("live_sessions").update({ status: "cancelled" }).eq("id", id).in("status", ["scheduled", "live"]).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("live_update_failed");
    revalidatePath("/live");
    return { ok: true };
  } catch (e) { return fail(e); }
}
