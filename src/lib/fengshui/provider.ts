import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { featureEnabled } from "@/lib/flags/server";
import type { FengShuiInput, FengShuiResult } from "./engine";
import { mapExternal, normalizeRoxy, type ProviderId, type ProviderMode } from "./provider-schema";

export type ProviderConfig = { provider: ProviderId; mode: ProviderMode; endpoint: string | null; hasKey: boolean; dailyQuota: number; cacheHours: number };

export async function loadProviderConfig(): Promise<ProviderConfig> {
  const { data } = await supabaseAdmin().from("feng_shui_provider").select("provider, mode, endpoint, key_enc, daily_quota_per_user, cache_hours").eq("id", 1).maybeSingle();
  return {
    provider: (data?.provider as ProviderId) ?? "builtin", mode: (data?.mode as ProviderMode) ?? "off", endpoint: data?.endpoint ?? null,
    hasKey: Boolean(data?.key_enc), dailyQuota: data?.daily_quota_per_user ?? 20, cacheHours: data?.cache_hours ?? 168,
  };
}

export async function loadKey(): Promise<string | null> {
  const { data } = await supabaseAdmin().from("feng_shui_provider").select("key_enc").eq("id", 1).maybeSingle();
  if (!data?.key_enc) return null;
  try { return decryptPii(data.key_enc, "feng_shui_provider"); } catch { return null; }
}
export async function saveProviderKey(key: string | null): Promise<void> {
  const { error } = await supabaseAdmin().from("feng_shui_provider").update({ key_enc: key ? encryptPii(key, "feng_shui_provider") : null }).eq("id", 1);
  if (error) throw error;
}

/** ส่งข้อมูลทรัพย์ (ไม่มีเลขที่บ้านหรือข้อมูลส่วนตัว) ไปผู้ให้บริการ — เวลารอไม่เกิน 8 วินาที */
export async function callProvider(cfg: Pick<ProviderConfig, "provider" | "endpoint">, input: FengShuiInput, key: string | null): Promise<FengShuiResult | null> {
  if (cfg.provider === "builtin" || !cfg.endpoint) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (key) { if (cfg.provider === "roxyapi") headers["X-API-Key"] = key; else headers.Authorization = `Bearer ${key}`; }
    const res = await fetch(cfg.endpoint, { method: "POST", headers, body: JSON.stringify({ schema: "feng-shui-input.v1", input }), signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return mapExternal(cfg.provider === "roxyapi" ? normalizeRoxy(json) : json, cfg.provider, input.evaluationDate ?? new Date().toISOString().slice(0, 10));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const hashInput = (i: FengShuiInput) => createHash("sha256").update(JSON.stringify(i)).digest("hex").slice(0, 32);

/** ผลจากผู้ให้บริการภายนอกของทรัพย์หนึ่ง: ตรวจสวิตช์ → แคช → โควตาผู้ใช้ → เรียก → เก็บแคช. คืน null ถ้าปิด/เกินโควตา/ล้มเหลว */
export async function externalReport(listingId: string, userId: string | null, input: FengShuiInput): Promise<{ result: FengShuiResult; cached: boolean; mode: ProviderMode } | null> {
  if (!userId || !(await featureEnabled("feng_shui")) || !(await featureEnabled("feng_shui_external"))) return null;
  const cfg = await loadProviderConfig();
  if (cfg.mode === "off" || cfg.provider === "builtin" || !cfg.endpoint) return null;
  // ไม่ส่งข้อมูลส่วนบุคคลออกนอกระบบ: ตัดเลขที่บ้านและวันเกิดออก ส่งเฉพาะ kua group ที่คำนวณแล้วไม่ได้ — ส่งเฉพาะข้อมูลทรัพย์
  const safe: FengShuiInput = { ...input, unitNumber: null, owner: null };
  const admin = supabaseAdmin();
  const subject = "listing";
  const h = hashInput(safe);
  const { data: hit } = await admin.from("feng_shui_cache").select("input_hash, result, created_at").eq("listing_id", listingId).eq("subject_key", subject).eq("provider", cfg.provider).maybeSingle();
  if (hit && hit.input_hash === h && Date.now() - new Date(hit.created_at).getTime() < cfg.cacheHours * 3600_000) {
    return { result: hit.result as FengShuiResult, cached: true, mode: cfg.mode };
  }
  const { data: ok } = await admin.rpc("feng_shui_bump_usage", { p_user: userId, p_limit: cfg.dailyQuota });
  if (!ok) return null;
  const result = await callProvider(cfg, safe, await loadKey());
  if (!result) return null;
  await admin.from("feng_shui_cache").upsert({ listing_id: listingId, subject_key: subject, provider: cfg.provider, input_hash: h, result, created_at: new Date().toISOString() }, { onConflict: "listing_id,subject_key,provider" });
  return { result, cached: false, mode: cfg.mode };
}
