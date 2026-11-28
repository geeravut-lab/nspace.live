import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii, piiKey } from "@/lib/crypto/pii";
import { audit } from "@/lib/audit/server";
import { loadBrand } from "@/lib/brand/server";
import { DICTS, type Lang } from "@/lib/i18n/dict";
import { buildLineMessage } from "./flex";
import { hashLinkCode, newLinkCode } from "./signature";
import { deliverQueued, type DeliverDeps, type DeliverSummary, type PushResult, type QueueRow } from "./deliver";

const LINE_API = (process.env.LINE_API_BASE ?? "https://api.line.me") + "/v2/bot/message"; // LINE_API_BASE: ใช้เฉพาะชี้ไปตัวจำลองตอนทดสอบในเครื่อง
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live";

export type LineConfig = { enabled: boolean; basicId: string | null; secret: string | null; token: string | null };
export async function loadLineConfig(): Promise<LineConfig> {
  const { data } = await supabaseAdmin().from("line_settings").select("enabled, basic_id, channel_secret_enc, access_token_enc").eq("id", 1).maybeSingle();
  const dec = (s: string | null | undefined, aad: string) => { try { return s ? decryptPii(s, aad) : null; } catch { return null; } };
  return { enabled: Boolean(data?.enabled), basicId: data?.basic_id ?? null, secret: dec(data?.channel_secret_enc, "line_secret"), token: dec(data?.access_token_enc, "line_token") };
}
export async function saveLineConfig(p: { enabled: boolean; basicId: string | null; secret?: string; token?: string; clearSecret?: boolean; clearToken?: boolean }): Promise<void> {
  const patch: Record<string, unknown> = { enabled: p.enabled, basic_id: p.basicId };
  if (p.secret) patch.channel_secret_enc = encryptPii(p.secret, "line_secret"); else if (p.clearSecret) patch.channel_secret_enc = null;
  if (p.token) patch.access_token_enc = encryptPii(p.token, "line_token"); else if (p.clearToken) patch.access_token_enc = null;
  const { data, error } = await supabaseAdmin().from("line_settings").update(patch).eq("id", 1).select("id");
  if (error || data?.length !== 1) throw error ?? new Error("line_save_failed");
}

export async function pushToLine(token: string, to: string, message: unknown, retryKey: string): Promise<PushResult> {
  try {
    const res = await fetch(`${LINE_API}/push`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Line-Retry-Key": retryKey },
      body: JSON.stringify({ to, messages: [message] }),
    });
    if (res.status === 200 || res.status === 409) return { status: res.status };
    return { status: res.status, error: (await res.text().catch(() => "")).slice(0, 120) };
  } catch (e) {
    return { status: 0, error: (e as Error)?.message?.slice(0, 80) ?? "network" };
  }
}
/** ตอบกลับในแชต (ไม่นับโควตา push) — กลืน error */
export async function replyToLine(token: string, replyToken: string, text: string): Promise<void> {
  try {
    await fetch(`${LINE_API}/reply`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(6000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ replyToken, messages: [{ type: "text", text: text.slice(0, 1000) }] }) });
  } catch { /* ผูกสำเร็จไปแล้ว การตอบไม่ถึงต้องไม่ทำให้งานล้ม */ }
}

const linkKey = () => createHash("sha256").update("line-code:" + (piiKey()?.toString("base64") ?? "unset")).digest("hex");
const monthStartBangkok = (now: number) => { const d = new Date(now + 7 * 3600_000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 7 * 3600_000).toISOString(); };

// ───────────────────────── ผูกบัญชี ─────────────────────────
export async function startLineLink(userId: string): Promise<{ ok: true; code: string; basicId: string | null; expiresAt: string } | { ok: false; code: string }> {
  const cfg = await loadLineConfig();
  if (!cfg.enabled || !cfg.secret || !cfg.token || !piiKey()) return { ok: false, code: "err_channel_unavailable" };
  const code = newLinkCode();
  const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
  const { data, error } = await supabaseAdmin().from("line_links").upsert(
    { user_id: userId, line_user_id: null, status: "pending", code_hash: hashLinkCode(code, linkKey()), code_expires_at: expiresAt, attempts: 0, last_error: null, verified_at: null },
    { onConflict: "user_id" },
  ).select("user_id");
  if (error || data?.length !== 1) throw error ?? new Error("link_start_failed");
  return { ok: true, code, basicId: cfg.basicId, expiresAt };
}

/** เรียกจาก webhook เท่านั้น: ค้นด้วย hash (ไม่รู้ล่วงหน้าว่ารหัสเป็นของใคร) */
export async function bindLine(code: string, lineUserId: string): Promise<{ ok: true; userId: string } | { ok: false; reason: "invalid" | "expired" | "taken" }> {
  const admin = supabaseAdmin();
  const hash = hashLinkCode(code, linkKey());
  const { data: row } = await admin.from("line_links").select("user_id, code_expires_at, attempts").eq("status", "pending").eq("code_hash", hash).maybeSingle();
  if (!row) return { ok: false, reason: "invalid" };
  if (!row.code_expires_at || new Date(row.code_expires_at).getTime() < Date.now() || row.attempts >= 5) return { ok: false, reason: "expired" };
  const { data: other } = await admin.from("line_links").select("user_id").eq("line_user_id", lineUserId).neq("user_id", row.user_id).maybeSingle();
  if (other) return { ok: false, reason: "taken" }; // บัญชี LINE หนึ่งผูกได้กับผู้ใช้เดียว ไม่ยึดจากบัญชีอื่นอัตโนมัติ
  const up = await admin.from("line_links").update({ line_user_id: lineUserId, status: "active", code_hash: null, code_expires_at: null, verified_at: new Date().toISOString(), last_error: null })
    .eq("user_id", row.user_id).eq("status", "pending").select("user_id"); // เงื่อนไข status=pending กันสองคำขอผูกพร้อมกัน
  if (up.error || up.data?.length !== 1) return { ok: false, reason: "invalid" };
  await audit({ by: row.user_id, action: "line.link", entity: "line_links", entityId: row.user_id });
  return { ok: true, userId: row.user_id };
}
export async function lineUnfollowed(lineUserId: string): Promise<void> {
  await supabaseAdmin().from("line_links").update({ status: "stopped", last_error: "unfollowed" }).eq("line_user_id", lineUserId).eq("status", "active").select("user_id");
}
export async function disconnectLine(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("line_links").delete().eq("user_id", userId).select("user_id");
  if (error) throw error;
  if (data?.length) await audit({ by: userId, action: "line.unlink", entity: "line_links", entityId: userId });
  return Boolean(data?.length);
}
/** ผู้ส่งเดาแบบรัว ๆ: นับความพยายามต่อ LINE userId (hash) ย้อนหลัง 10 นาที */
export async function bindRateLimited(lineUserId: string): Promise<boolean> {
  const who = createHash("sha256").update(lineUserId).digest("hex").slice(0, 16);
  const admin = supabaseAdmin();
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin.from("line_log").select("id", { count: "exact", head: true }).eq("event", "bind_try").eq("detail", who).gte("at", since);
  if ((count ?? 0) >= 10) return true;
  await admin.from("line_log").insert({ event: "bind_try", detail: who });
  return false;
}
export async function userLang(userId: string): Promise<Lang> {
  const { data } = await supabaseAdmin().from("profiles").select("lang").eq("id", userId).maybeSingle();
  return data?.lang === "en" ? "en" : "th";
}

// ───────────────────────── ส่งคิว ─────────────────────────
export async function lineDeps(cfg: LineConfig, now: () => number = Date.now): Promise<DeliverDeps> {
  const admin = supabaseAdmin();
  const brand = await loadBrand();
  const rows = new Map<string, { title: string; body: string; href: string | null; image_url: string | null; user_id: string }>();
  return {
    now, hasToken: () => Boolean(cfg.token),
    settings: async () => {
      const { data } = await admin.from("notification_settings").select("line_monthly_cap, line_reserve, halted_until").eq("id", 1).maybeSingle();
      return { cap: data?.line_monthly_cap ?? 200, reserve: data?.line_reserve ?? 20, haltedUntil: data?.halted_until ? new Date(data.halted_until).getTime() : null };
    },
    sentThisMonth: async () => (await admin.from("notification_queue").select("id", { count: "exact", head: true }).eq("status", "sent").gte("sent_at", monthStartBangkok(now()))).count ?? 0,
    fetchDue: async (limit) => {
      const { data } = await admin.from("notification_queue").select("id, user_id, urgent, attempts, title, body, href, image_url").eq("status", "queued").order("urgent", { ascending: false }).order("created_at", { ascending: true }).limit(limit);
      for (const r of data ?? []) rows.set(r.id, r);
      return (data ?? []) as QueueRow[];
    },
    lineUserId: async (uid) => {
      const { data } = await admin.from("line_links").select("line_user_id, status").eq("user_id", uid).maybeSingle();
      return data?.status === "active" ? data.line_user_id : null;
    },
    push: async (row, to) => {
      const r = rows.get(row.id);
      if (!r || !cfg.token) return { status: 0, error: "missing" };
      const lang = await userLang(r.user_id);
      const msg = buildLineMessage({ title: r.title, body: r.body, href: r.href, imageUrl: r.image_url }, { base: SITE, appName: brand.shortName, openLabel: DICTS[lang].nt_open_label });
      return pushToLine(cfg.token, to, msg, row.id);
    },
    update: async (id, patch) => { await admin.from("notification_queue").update(patch).eq("id", id).select("id"); },
    halt: async (untilMs, reason) => { await admin.from("notification_settings").update({ halted_until: new Date(untilMs).toISOString(), halted_reason: reason }).eq("id", 1).select("id"); },
    log: async (event, userId, detail) => { await admin.from("line_log").insert({ event, user_id: userId, detail }); },
  };
}

export async function runLineDelivery(batch = 20): Promise<DeliverSummary> {
  const cfg = await loadLineConfig();
  if (!cfg.enabled) return { sent: 0, failed: 0, blocked: 0, skipped: 0, retrying: 0, stopped: "no_token" };
  return deliverQueued(await lineDeps(cfg), batch);
}
