import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchSurroundings } from "./osm";
import type { Surroundings } from "./score";

const TTL_MS = 30 * 86_400_000;

/** ข้อมูลรอบที่ตั้งจากแคช; ไม่มี/เก่าเกิน 30 วัน → ดึงจาก OSM (รอไม่เกิน 12 วินาที) แล้วเก็บแคช; ดึงไม่ได้ = ใช้ของเก่า/null */
export async function getSurroundings(listingId: string, lat: number | null, lng: number | null): Promise<Surroundings | null> {
  if (lat == null || lng == null) return null;
  const admin = supabaseAdmin();
  const { data } = await admin.from("listing_surroundings").select("data, fetched_at").eq("listing_id", listingId).maybeSingle();
  const stale = !data || Date.now() - new Date(data.fetched_at).getTime() > TTL_MS;
  if (!stale) return data!.data as Surroundings;
  const fresh = await fetchSurroundings(lat, lng, 12000);
  if (!fresh) return (data?.data as Surroundings | undefined) ?? null;
  await admin.from("listing_surroundings").upsert({ listing_id: listingId, data: fresh, source: "osm", fetched_at: new Date().toISOString() }, { onConflict: "listing_id" });
  return fresh;
}
