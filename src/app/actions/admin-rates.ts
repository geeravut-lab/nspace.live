"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { updateSettings } from "@/lib/settings/server";
import { RATE_KEYS, ratesProblem } from "@/lib/calc/finance";

export async function saveRatesAction(raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    const user = await requireAdmin();
    const clean: Record<string, unknown> = {};
    for (const k of RATE_KEYS) clean[k] = raw?.[k];
    if (ratesProblem(clean)) return { ok: false, code: "err_rates_invalid" };
    if (!(await updateSettings({ rates: clean }, user.id))) return { ok: false, code: "err_save_failed" };
    await audit({ by: user.id, role: "admin", action: "settings.rates", entity: "platform_settings", entityId: "1" });
    revalidatePath("/calculators");
    return { ok: true };
  } catch (e) {
    const m = (e as Error)?.message;
    return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" };
  }
}
