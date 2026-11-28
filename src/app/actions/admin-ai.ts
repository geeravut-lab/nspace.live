"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { MODEL_RE, EDITABLE_TASKS } from "@/lib/ai/registry";
import { PROVIDER_IDS, TASK_KINDS, AiError, type ProviderId, type TaskKind } from "@/lib/ai/types";
import { clearAiCache, listModelsFor, runAi, saveAiKey, systemFor, testModel, loadAiState } from "@/lib/ai/server";
import { SCHEMAS } from "@/lib/ai/prompts";
import { screenPromptAddition } from "@/lib/ai/guard";

export type AR = { ok: true; note?: string; models?: string[]; ms?: number } | { ok: false; code: string; reasons?: string[] };
const fail = (e: unknown): { ok: false; code: string } => { const m = (e as Error)?.message; return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" }; };
const isProvider = (v: unknown): v is ProviderId => (PROVIDER_IDS as readonly string[]).includes(v as string);
const isTask = (v: unknown): v is TaskKind => (TASK_KINDS as readonly string[]).includes(v as string);

export async function saveAiSettingsAction(i: {
  routes: Record<string, { primary: string; fallback: string }>; models: Record<string, Record<string, string>>; dailyLimit: number; keys: Partial<Record<string, string>>; clearKeys: string[];
}): Promise<AR> {
  try {
    const user = await requireAdmin();
    const status = await loadAiState(true);
    const route_overrides: Record<string, { primary: string; fallback: string }> = {};
    for (const [t, r] of Object.entries(i.routes ?? {})) {
      if (!isTask(t) || !isProvider(r?.primary) || !(isProvider(r?.fallback) || r?.fallback === "none")) return { ok: false, code: "err_unknown" };
      // provider ที่ไม่มี key เลือกเป็น primary/fallback ไม่ได้ (ยกเว้นกำลังใส่ key ใหม่ในคำขอนี้)
      for (const p of [r.primary, r.fallback]) if (isProvider(p) && !status.keys[p] && !i.keys?.[p]) return { ok: false, code: "err_ai_provider_no_key" };
      route_overrides[t] = { primary: r.primary, fallback: r.fallback };
    }
    const model_overrides: Record<string, Record<string, string>> = {};
    for (const [p, m] of Object.entries(i.models ?? {})) {
      if (!isProvider(p)) return { ok: false, code: "err_unknown" };
      for (const [t, id] of Object.entries(m ?? {})) {
        if (!id) continue;
        if (!isTask(t) || !MODEL_RE.test(id)) return { ok: false, code: "err_ai_model" };
        (model_overrides[p] ??= {})[t] = id;
      }
    }
    const limit = Math.trunc(Number(i.dailyLimit));
    if (!(limit >= 0 && limit <= 1000)) return { ok: false, code: "err_unknown" };
    for (const [p, k] of Object.entries(i.keys ?? {})) {
      if (!isProvider(p) || !k) continue;
      const key = k.trim();
      if (!piiConfigured()) return { ok: false, code: "err_pii_not_configured" };
      if (key.length > 300 || /\s/.test(key)) return { ok: false, code: "err_unknown" };
      await saveAiKey(p, key);
    }
    for (const p of i.clearKeys ?? []) if (isProvider(p)) await saveAiKey(p, null);
    const up = await supabaseAdmin().from("ai_settings").update({ route_overrides, model_overrides, daily_limit_per_user: limit, updated_by: user.id }).eq("id", 1).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("ai_save_failed");
    clearAiCache();
    await audit({ by: user.id, role: "admin", action: "settings.ai", entity: "ai_settings", entityId: "1", detail: { limit, keys_changed: Object.values(i.keys ?? {}).some(Boolean) || (i.clearKeys ?? []).length > 0 } });
    revalidatePath("/admin/ai");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function testAiModelAction(provider: string, model: string): Promise<AR> {
  try {
    await requireAdmin();
    if (!isProvider(provider) || !MODEL_RE.test(model)) return { ok: false, code: "err_ai_model" };
    const r = await testModel(provider, model);
    return r.ok ? { ok: true, ms: r.ms } : { ok: false, code: "err_provider_failed" };
  } catch (e) { return fail(e); }
}

export async function listAiModelsAction(provider: string): Promise<AR> {
  try {
    await requireAdmin();
    if (!isProvider(provider)) return { ok: false, code: "err_unknown" };
    return { ok: true, models: (await listModelsFor(provider)).slice(0, 100) };
  } catch (e) { return e instanceof AiError ? { ok: false, code: "err_provider_failed" } : fail(e); }
}

/** บันทึกคำสั่งเพิ่ม: ด่านโค้ด + AI reviewer (ตอบไม่ได้ = ไม่บันทึก — fail closed) → insert-only */
export async function savePromptAdditionAction(task: string, body: string): Promise<AR> {
  try {
    const user = await requireAdmin();
    if (!isTask(task) || !EDITABLE_TASKS.includes(task)) return { ok: false, code: "err_ai_task_locked" };
    const text = (body ?? "").trim();
    if (text) {
      const s = screenPromptAddition(text);
      if (!s.ok) return { ok: false, code: "err_prompt_rejected", reasons: s.reasons };
      let verdict: { safe?: boolean } | undefined;
      try {
        const res = await runAi("prompt_review", { system: await systemFor("prompt_review", "en"), prompt: `Operator prompt addition for task "${task}":\n<addition>\n${text.replace(/</g, "‹")}\n</addition>`, jsonSchema: SCHEMAS.prompt_review as unknown as Record<string, unknown>, maxTokens: 300 });
        verdict = res.json as { safe?: boolean };
      } catch { return { ok: false, code: "err_prompt_review_unavailable" }; }
      if (verdict?.safe !== true) return { ok: false, code: "err_prompt_rejected", reasons: ["reviewer"] };
    }
    const ins = await supabaseAdmin().from("ai_prompt_versions").insert({ task, body: text, created_by: user.id }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("prompt_save_failed");
    clearAiCache();
    await audit({ by: user.id, role: "admin", action: "settings.ai_prompt", entity: "ai_prompt_versions", entityId: String(ins.data[0].id), detail: { task, cleared: text === "" } });
    revalidatePath("/admin/prompts");
    return { ok: true };
  } catch (e) { return fail(e); }
}
