"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { endpointProblem } from "@/lib/fengshui/endpoint";
import { MODES, PROVIDERS } from "@/lib/fengshui/provider-schema";
import { callProvider, loadKey, loadProviderConfig, saveProviderKey } from "@/lib/fengshui/provider";


export type AdminResult = { ok: true; score?: number } | { ok: false; code: string };

export async function saveFengShuiProviderAction(input: {
  provider: string; mode: string; endpoint: string; dailyQuota: number; cacheHours: number; apiKey?: string; clearKey?: boolean;
}): Promise<AdminResult> {
  try {
    const user = await requireAdmin();
    if (!(PROVIDERS as readonly string[]).includes(input.provider) || !(MODES as readonly string[]).includes(input.mode)) return { ok: false, code: "err_unknown" };
    const endpoint = input.endpoint.trim();
    if (input.provider !== "builtin" && input.mode !== "off") {
      if (!endpoint || endpointProblem(endpoint)) return { ok: false, code: "err_endpoint_invalid" };
    } else if (endpoint && endpointProblem(endpoint)) return { ok: false, code: "err_endpoint_invalid" };
    const quota = Math.trunc(Number(input.dailyQuota));
    const hours = Math.trunc(Number(input.cacheHours));
    if (!(quota >= 0 && quota <= 1000) || !(hours >= 1 && hours <= 8760)) return { ok: false, code: "err_unknown" };
    const key = (input.apiKey ?? "").trim();
    if (key && !piiConfigured()) return { ok: false, code: "err_pii_not_configured" };
    if (key.length > 500) return { ok: false, code: "err_unknown" };
    const { data, error } = await supabaseAdmin().from("feng_shui_provider")
      .update({ provider: input.provider, mode: input.mode, endpoint: endpoint || null, daily_quota_per_user: quota, cache_hours: hours })
      .eq("id", 1).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("save_failed");
    if (key) await saveProviderKey(key);
    else if (input.clearKey) await saveProviderKey(null);
    await audit({ by: user.id, role: "admin", action: "fengshui.provider_update", entity: "feng_shui_provider", entityId: "1", detail: { provider: input.provider, mode: input.mode, quota, hours, key_changed: Boolean(key) || Boolean(input.clearKey) } });
    revalidatePath("/admin/feng-shui");
    return { ok: true };
  } catch (e) {
    const m = (e as Error)?.message;
    if (m?.startsWith("err_")) return { ok: false, code: m };
    console.error("[admin fengshui] failed:", m);
    return { ok: false, code: "err_unknown" };
  }
}

/** ทดสอบเรียกผู้ให้บริการด้วยทรัพย์ตัวอย่าง (ไม่ใช้ข้อมูลจริง ไม่นับโควตา) */
export async function testFengShuiProviderAction(): Promise<AdminResult> {
  try {
    const user = await requireAdmin();
    const cfg = await loadProviderConfig();
    if (cfg.provider === "builtin" || !cfg.endpoint) return { ok: false, code: "err_endpoint_invalid" };
    const r = await callProvider(cfg, { propertyType: "detached_house", facingDeg: 180, buildYear: 2024, flags: ["BACK_SUPPORT"], evaluationDate: new Date().toISOString().slice(0, 10) }, await loadKey());
    await audit({ by: user.id, role: "admin", action: "fengshui.provider_test", entity: "feng_shui_provider", entityId: "1", detail: { ok: Boolean(r) } });
    return r ? { ok: true, score: r.score } : { ok: false, code: "err_provider_failed" };
  } catch (e) {
    const m = (e as Error)?.message;
    return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" };
  }
}
