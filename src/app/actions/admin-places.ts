"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { piiConfigured } from "@/lib/crypto/pii";
import { fetchPlaces, savePlacesConfig } from "@/lib/living/server";

export type PlacesResult = { ok: true; provider?: string; ms?: number; transit?: number | null; hospital?: number | null } | { ok: false; code: string };
const fail = (e: unknown): { ok: false; code: string } => {
  const m = (e as Error)?.message;
  return { ok: false, code: m?.startsWith("err_") ? m : "err_unknown" };
};

export async function savePlacesProviderAction(input: { provider: string; apiKey?: string; clearKey?: boolean }): Promise<PlacesResult> {
  try {
    const user = await requireAdmin();
    if (input.provider !== "overpass" && input.provider !== "geoapify") return { ok: false, code: "err_unknown" };
    const key = (input.apiKey ?? "").trim();
    if (key && (!piiConfigured() || key.length > 200 || /\s/.test(key))) return { ok: false, code: piiConfigured() ? "err_unknown" : "err_pii_not_configured" };
    await savePlacesConfig(input.provider, key || null, Boolean(input.clearKey));
    await audit({ by: user.id, role: "admin", action: "settings.places_provider", entity: "places_provider", entityId: "1", detail: { provider: input.provider, key_changed: Boolean(key) || Boolean(input.clearKey) } });
    revalidatePath("/admin/places");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function testPlacesProviderAction(): Promise<PlacesResult> {
  try {
    const user = await requireAdmin();
    const t0 = Date.now();
    const r = await fetchPlaces(13.7563, 100.5018);
    await audit({ by: user.id, role: "admin", action: "settings.places_test", entity: "places_provider", entityId: "1", detail: { ok: Boolean(r) } });
    if (!r) return { ok: false, code: "err_provider_failed" };
    return { ok: true, provider: r.provider, ms: Date.now() - t0, transit: r.surroundings.transit_m, hospital: r.surroundings.hospital_m };
  } catch (e) {
    return fail(e);
  }
}

export async function clearSurroundingsCacheAction(): Promise<PlacesResult> {
  try {
    const user = await requireAdmin();
    const { error } = await supabaseAdmin().from("listing_surroundings").delete().not("listing_id", "is", null);
    if (error) throw error;
    await audit({ by: user.id, role: "admin", action: "settings.places_clear_cache", entity: "listing_surroundings" });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
