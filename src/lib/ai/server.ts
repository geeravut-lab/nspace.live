import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { loadBrand } from "@/lib/brand/server";
import { anthropic } from "./adapters/anthropic";
import { google } from "./adapters/google";
import { EXTRA_WRAP } from "./guard";
import { PROVIDERS, EDITABLE_TASKS } from "./registry";
import { parseAiSettings, type AiSettings } from "./route";
import { runAiWith } from "./run";
import { SYSTEMS } from "./prompts";
import { AiError, PROVIDER_IDS, type AiRequest, type AiResponse, type ProviderAdapter, type ProviderId, type TaskKind } from "./types";

const ADAPTERS: Record<ProviderId, ProviderAdapter> = { anthropic, google };
const TTL = 30_000;
let cache: { at: number; settings: AiSettings; keys: Partial<Record<ProviderId, string>>; extras: Partial<Record<TaskKind, string>> } | null = null;

type Row = { route_overrides: unknown; model_overrides: unknown; keys_enc: Record<string, string>; daily_limit_per_user: number };
async function load(fresh = false) {
  if (!fresh && cache && Date.now() - cache.at < TTL) return cache;
  const admin = supabaseAdmin();
  const { data } = await admin.from("ai_settings").select("route_overrides, model_overrides, keys_enc, daily_limit_per_user").eq("id", 1).maybeSingle();
  const row = (data ?? null) as Row | null;
  const keys: Partial<Record<ProviderId, string>> = {};
  for (const p of PROVIDER_IDS) {
    let k: string | null = null;
    const enc = row?.keys_enc?.[p];
    if (enc) { try { k = decryptPii(enc, `ai_key_${p}`); } catch { k = null; } }
    k = k ?? process.env[PROVIDERS[p].envKey]?.trim() ?? null;
    if (k) keys[p] = k;
  }
  const { data: pv } = await admin.from("ai_prompt_versions").select("task, body, id").order("id", { ascending: false }).limit(200);
  const extras: Partial<Record<TaskKind, string>> = {};
  for (const r of pv ?? []) if (!(r.task in extras)) extras[r.task as TaskKind] = r.body as string;
  cache = { at: Date.now(), settings: parseAiSettings(row), keys, extras };
  return cache;
}
export const clearAiCache = () => { cache = null; };
export const loadAiState = load;

export async function aiKeyStatus(): Promise<Record<ProviderId, "db" | "env" | "missing">> {
  const { data } = await supabaseAdmin().from("ai_settings").select("keys_enc").eq("id", 1).maybeSingle();
  const enc = (data?.keys_enc ?? {}) as Record<string, string>;
  return Object.fromEntries(PROVIDER_IDS.map((p) => [p, enc[p] ? "db" : process.env[PROVIDERS[p].envKey] ? "env" : "missing"])) as Record<ProviderId, "db" | "env" | "missing">;
}
export async function saveAiKey(p: ProviderId, key: string | null): Promise<void> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("ai_settings").select("keys_enc").eq("id", 1).maybeSingle();
  const keys = { ...((data?.keys_enc ?? {}) as Record<string, string>) };
  if (key) keys[p] = encryptPii(key, `ai_key_${p}`); else delete keys[p];
  const up = await admin.from("ai_settings").update({ keys_enc: keys }).eq("id", 1).select("id");
  if (up.error || up.data?.length !== 1) throw up.error ?? new Error("ai_key_failed");
  clearAiCache();
}

/** ประกอบ system prompt ของงาน (builder ตัวเดียวกับที่หน้า /admin/prompts แสดง) + คำสั่งเพิ่มของแอดมิน (เฉพาะงานที่แก้ได้) */
export async function systemFor(task: TaskKind, lang: "th" | "en"): Promise<string> {
  const [{ extras }, brand] = await Promise.all([load(), loadBrand()]);
  const base = SYSTEMS[task](lang, brand.shortName);
  const extra = EDITABLE_TASKS.includes(task) ? (extras[task] ?? "").trim() : "";
  return extra ? base + EXTRA_WRAP(extra) : base;
}

export async function runAi(task: TaskKind, req: AiRequest): Promise<AiResponse> {
  return runAiWith({
    settings: async () => (await load()).settings,
    hasKey: (p) => Boolean(cache?.keys[p]),
    call: async (p, r, model) => { const k = (await load()).keys[p]; if (!k) throw new AiError("not_configured"); return ADAPTERS[p].call(r, model, k); },
    log: async (e) => { await supabaseAdmin().from("ai_events").insert({ provider: e.provider, task: e.task, status: e.status, error_code: e.code, message: e.message }); },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  }, task, req);
}

/** ด่านโควตาต่อผู้ใช้ต่อวัน (ผู้เรียกทำก่อนทุกครั้ง) */
export async function consumeAiQuota(userId: string): Promise<boolean> {
  const limit = (await load()).settings.dailyLimit;
  const { data } = await supabaseAdmin().rpc("ai_bump_usage", { p_user: userId, p_limit: limit });
  return Boolean(data);
}

export async function listModelsFor(p: ProviderId): Promise<string[]> {
  const k = (await load(true)).keys[p];
  if (!k) throw new AiError("not_configured");
  return ADAPTERS[p].listModels(k);
}
/** ทดสอบ provider+model ตรง ๆ (ข้ามเส้นทาง/fallback) ด้วยคำสั่งสั้น */
export async function testModel(p: ProviderId, model: string): Promise<{ ok: boolean; ms: number; code?: string }> {
  const k = (await load(true)).keys[p];
  if (!k) return { ok: false, ms: 0, code: "not_configured" };
  const t0 = Date.now();
  try { await ADAPTERS[p].call({ prompt: "Reply with the single word: OK", maxTokens: 128 }, model, k); return { ok: true, ms: Date.now() - t0 }; }
  catch (e) { return { ok: false, ms: Date.now() - t0, code: e instanceof AiError ? `${e.code}${e.status ? "_" + e.status : ""}` : "network" }; }
}

export const hashKey = (...parts: string[]) => createHash("sha256").update(parts.join("\u0001")).digest("hex").slice(0, 40);

/** แคชผล AI ตามอินพุต (ผลซ้ำ = ไม่เสียโควตา/ต้นทุน) */
export async function cachedAi<T>(task: TaskKind, key: string, maxAgeMs: number, produce: () => Promise<T>): Promise<T> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("ai_cache").select("value, created_at").eq("key", key).maybeSingle();
  if (data && Date.now() - new Date(data.created_at).getTime() < maxAgeMs) return data.value as T;
  const v = await produce();
  await admin.from("ai_cache").upsert({ key, task, value: v as object, created_at: new Date().toISOString() }, { onConflict: "key" });
  return v;
}
