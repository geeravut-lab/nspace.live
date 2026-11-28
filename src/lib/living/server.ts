import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchSurroundings } from "./osm";
import type { Surroundings } from "./score";

const TTL_MS = 30 * 86_400_000;
const RETRY_MS = 10 * 60_000; // ดึงไม่สำเร็จ → ลองใหม่ได้ทุก 10 นาที (กันยิง Overpass ซ้ำทุกการเข้าชม)
const inflight = new Map<string, number>();

/** อ่านข้อมูลรอบที่ตั้งจากแคชเท่านั้น (หน้าทรัพย์ไม่รอเครือข่าย); ไม่มี/เก่าเกิน 30 วัน → สั่งดึงจาก OSM "หลังตอบหน้า" แล้วเก็บแคช — ผู้เข้าชมครั้งถัดไปเห็นข้อมูล */
export async function getSurroundings(listingId: string, lat: number | null, lng: number | null): Promise<Surroundings | null> {
  if (lat == null || lng == null) return null;
  const admin = supabaseAdmin();
  const { data } = await admin.from("listing_surroundings").select("data, fetched_at").eq("listing_id", listingId).maybeSingle();
  const stale = !data || Date.now() - new Date(data.fetched_at).getTime() > TTL_MS;
  if (stale && Date.now() - (inflight.get(listingId) ?? 0) > RETRY_MS) {
    inflight.set(listingId, Date.now());
    after(async () => {
      const got = await fetchSurroundings(lat, lng, 25_000);
      if (!got || got.failed.length === 5) return;
      // เก็บแคชเฉพาะเมื่อดึงครบทุกประเภท (ครบ = ใช้ 30 วัน; ไม่ครบ = เก็บ แต่ให้ลองใหม่เร็ว ๆ โดยตั้งเวลาให้เก่าลง)
      const old = got.failed.length ? new Date(Date.now() - TTL_MS + RETRY_MS * 3).toISOString() : new Date().toISOString();
      await admin.from("listing_surroundings").upsert({ listing_id: listingId, data: got.surroundings, source: "osm", fetched_at: old }, { onConflict: "listing_id" });
    });
  }
  return (data?.data as Surroundings | undefined) ?? null;
}
