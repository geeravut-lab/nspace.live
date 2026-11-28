import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { fetchSurroundings, summarize } from "./osm";
import { fetchGeoapify } from "./geoapify";
import type { Surroundings } from "./score";

const TTL_MS = 30 * 86_400_000;
const RETRY_MS = 10 * 60_000; // ดึงไม่สำเร็จ → ลองใหม่ได้ทุก 10 นาที (กันยิงผู้ให้บริการซ้ำทุกการเข้าชม)
const inflight = new Map<string, number>();

export type PlacesConfig = { provider: "overpass" | "geoapify"; hasKey: boolean };
export async function loadPlacesConfig(): Promise<PlacesConfig> {
  const { data } = await supabaseAdmin().from("places_provider").select("provider, key_enc").eq("id", 1).maybeSingle();
  return { provider: (data?.provider as PlacesConfig["provider"]) ?? "overpass", hasKey: Boolean(data?.key_enc) };
}
async function loadPlacesKey(): Promise<string | null> {
  const { data } = await supabaseAdmin().from("places_provider").select("key_enc").eq("id", 1).maybeSingle();
  if (!data?.key_enc) return null;
  try { return decryptPii(data.key_enc, "places_provider"); } catch { return null; }
}
export async function savePlacesConfig(provider: "overpass" | "geoapify", key: string | null | undefined, clearKey: boolean): Promise<void> {
  const patch: Record<string, unknown> = { provider };
  if (key) patch.key_enc = encryptPii(key, "places_provider");
  else if (clearKey) patch.key_enc = null;
  const { data, error } = await supabaseAdmin().from("places_provider").update(patch).eq("id", 1).select("id");
  if (error || data?.length !== 1) throw error ?? new Error("places_save_failed");
}

/** ดึงตามผู้ให้บริการที่ตั้งไว้ — คืน null เมื่อดึงไม่ได้ (ไม่เดา) */
export async function fetchPlaces(lat: number, lng: number): Promise<{ surroundings: Surroundings; incomplete: boolean; provider: string } | null> {
  const cfg = await loadPlacesConfig();
  if (cfg.provider === "geoapify") {
    const key = await loadPlacesKey();
    if (key) {
      const g = await fetchGeoapify(lat, lng, key);
      if (g) return { surroundings: summarize({ lat, lng }, g.elements), incomplete: g.failed > 0, provider: "geoapify" };
    }
  }
  const o = await fetchSurroundings(lat, lng, 25_000);
  return o ? { surroundings: o.surroundings, incomplete: o.failed.length > 0, provider: "overpass" } : null;
}

/** อ่านข้อมูลรอบที่ตั้งจากแคชเท่านั้น (หน้าทรัพย์ไม่รอเครือข่าย); ไม่มี/เก่าเกิน 30 วัน → ดึง "หลังตอบหน้า" แล้วเก็บแคช — ผู้เข้าชมครั้งถัดไปเห็นข้อมูล */
export async function getSurroundings(listingId: string, lat: number | null, lng: number | null): Promise<Surroundings | null> {
  if (lat == null || lng == null) return null;
  const admin = supabaseAdmin();
  const { data } = await admin.from("listing_surroundings").select("data, fetched_at").eq("listing_id", listingId).maybeSingle();
  const stale = !data || Date.now() - new Date(data.fetched_at).getTime() > TTL_MS;
  if (stale && Date.now() - (inflight.get(listingId) ?? 0) > RETRY_MS) {
    inflight.set(listingId, Date.now());
    after(async () => {
      const got = await fetchPlaces(lat, lng);
      if (!got) return;
      // ครบทุกประเภท = ใช้ 30 วัน; ไม่ครบ = เก็บไว้แต่ทำให้ "เก่า" เร็วเพื่อให้ลองใหม่ภายในไม่กี่นาที
      const at = got.incomplete ? new Date(Date.now() - TTL_MS + RETRY_MS * 3).toISOString() : new Date().toISOString();
      await admin.from("listing_surroundings").upsert({ listing_id: listingId, data: got.surroundings, source: got.provider, fetched_at: at }, { onConflict: "listing_id" });
    });
  }
  return (data?.data as Surroundings | undefined) ?? null;
}
