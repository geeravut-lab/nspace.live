"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { loadBrand } from "@/lib/brand/server";
import { buildLineMessage } from "@/lib/line/flex";
import { loadLineConfig, pushToLine, saveLineConfig } from "@/lib/line/server";
import { DICTS } from "@/lib/i18n/dict";

export type AR = { ok: true; note?: string } | { ok: false; code: string };
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" }; };

export async function saveLineSettingsAction(i: { enabled: boolean; basicId: string; secret?: string; token?: string; clearSecret?: boolean; clearToken?: boolean }): Promise<AR> {
  try {
    const user = await requireAdmin();
    const basic = i.basicId.trim();
    if (basic && !/^@?[A-Za-z0-9._-]{3,40}$/.test(basic)) return { ok: false, code: "err_line_basic" };
    const secret = (i.secret ?? "").trim(), token = (i.token ?? "").trim();
    if ((secret || token) && !piiConfigured()) return { ok: false, code: "err_pii_not_configured" };
    if (secret.length > 200 || token.length > 400 || /\s/.test(secret + token)) return { ok: false, code: "err_unknown" };
    await saveLineConfig({ enabled: Boolean(i.enabled), basicId: basic || null, secret: secret || undefined, token: token || undefined, clearSecret: i.clearSecret, clearToken: i.clearToken });
    await audit({ by: user.id, role: "admin", action: "settings.line", entity: "line_settings", entityId: "1", detail: { enabled: Boolean(i.enabled), secret_changed: Boolean(secret) || Boolean(i.clearSecret), token_changed: Boolean(token) || Boolean(i.clearToken) } });
    revalidatePath("/admin/line");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function saveLineLimitsAction(i: { cap: number; reserve: number; resume?: boolean }): Promise<AR> {
  try {
    const user = await requireAdmin();
    const cap = Math.trunc(Number(i.cap)), reserve = Math.trunc(Number(i.reserve));
    if (!(cap >= 0 && cap <= 1_000_000) || !(reserve >= 0 && reserve <= cap)) return { ok: false, code: "err_line_limits" };
    const patch: Record<string, unknown> = { line_monthly_cap: cap, line_reserve: reserve };
    if (i.resume) { patch.halted_until = null; patch.halted_reason = null; }
    const { data, error } = await supabaseAdmin().from("notification_settings").update(patch).eq("id", 1).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("limits_failed");
    await audit({ by: user.id, role: "admin", action: "settings.line_limits", entity: "notification_settings", entityId: "1", detail: { cap, reserve, resumed: Boolean(i.resume) } });
    revalidatePath("/admin/line");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ส่งการ์ดทดสอบถึง LINE ที่ผูกกับบัญชีแอดมินเอง (ไม่นับเป็นข้อความถึงผู้อื่น) */
export async function testLinePushAction(): Promise<AR> {
  try {
    const user = await requireAdmin();
    const cfg = await loadLineConfig();
    if (!cfg.token) return { ok: false, code: "err_channel_unavailable" };
    const { data } = await supabaseAdmin().from("line_links").select("line_user_id, status").eq("user_id", user.id).maybeSingle();
    if (data?.status !== "active" || !data.line_user_id) return { ok: false, code: "err_line_admin_not_linked" };
    const brand = await loadBrand();
    const msg = buildLineMessage({ title: DICTS.th.adm_line_test_title, body: DICTS.th.adm_line_test_body, href: "/admin/line", imageUrl: null }, { base: process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live", appName: brand.shortName, openLabel: DICTS.th.nt_open_label });
    const r = await pushToLine(cfg.token, data.line_user_id, msg, crypto.randomUUID());
    await audit({ by: user.id, role: "admin", action: "settings.line_test", entity: "line_settings", entityId: "1", detail: { status: r.status } });
    return r.status === 200 ? { ok: true } : { ok: false, code: "err_provider_failed" };
  } catch (e) { return fail(e); }
}
