// ดึงสิ่งอำนวยความสะดวกรอบที่ตั้งจาก OpenStreetMap (Overpass API) — แยกส่วนแปลงผลเป็นฟังก์ชันบริสุทธิ์เพื่อทดสอบ
import type { Surroundings } from "./score";

export type OsmElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
type Cls = "transit" | "school" | "hospital" | "market" | "park";

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function classify(t: Record<string, string> | undefined): Cls | null {
  if (!t) return null;
  if (t.railway && /^(station|subway_entrance|halt|tram_stop)$/.test(t.railway)) return "transit";
  if (t.public_transport === "station" || t.highway === "bus_stop") return "transit";
  if (t.amenity && /^(school|kindergarten|university|college)$/.test(t.amenity)) return "school";
  if ((t.amenity && /^(hospital|clinic)$/.test(t.amenity)) || t.healthcare === "hospital") return "hospital";
  if ((t.shop && /^(supermarket|convenience|mall|department_store)$/.test(t.shop)) || t.amenity === "marketplace") return "market";
  if (t.leisure && /^(park|garden)$/.test(t.leisure)) return "park";
  return null;
}

export function summarize(center: { lat: number; lng: number }, els: OsmElement[]): Surroundings {
  const best: Record<Cls, number | null> = { transit: null, school: null, hospital: null, market: null, park: null };
  const counts: Record<Cls, number> = { transit: 0, school: 0, hospital: 0, market: 0, park: 0 };
  for (const e of els) {
    const c = classify(e.tags);
    const pt = e.center ?? (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null);
    if (!c || !pt) continue;
    const d = Math.round(haversineM(center, { lat: pt.lat, lng: pt.lon }));
    counts[c]++;
    if (best[c] == null || d < (best[c] as number)) best[c] = d;
  }
  return { transit_m: best.transit, school_m: best.school, hospital_m: best.hospital, market_m: best.market, park_m: best.park, counts };
}

export function overpassQuery(lat: number, lng: number): string {
  const a = (r: number) => `(around:${r},${lat.toFixed(5)},${lng.toFixed(5)})`;
  return `[out:json][timeout:20];(
nwr${a(2000)}[railway~"^(station|subway_entrance|halt|tram_stop)$"];
nwr${a(2000)}[public_transport=station];
nwr${a(800)}[highway=bus_stop];
nwr${a(2000)}[amenity~"^(school|kindergarten|university|college)$"];
nwr${a(3500)}[amenity~"^(hospital|clinic)$"];
nwr${a(1500)}[shop~"^(supermarket|convenience|mall|department_store)$"];
nwr${a(1500)}[amenity=marketplace];
nwr${a(2000)}[leisure~"^(park|garden)$"];
);out center tags 400;`;
}

export const OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

/** ดึงและสรุป — ลองทีละเซิร์ฟเวอร์; ล้มเหลว/หมดเวลา = null (ผู้เรียกแสดง "ยังไม่มีข้อมูล" ไม่ให้หน้าล่ม) */
export async function fetchSurroundings(lat: number, lng: number, timeoutMs = 15_000): Promise<Surroundings | null> {
  const deadline = Date.now() + timeoutMs;
  for (const url of OVERPASS_URLS) {
    const left = deadline - Date.now();
    if (left < 1500) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), left);
    try {
      const res = await fetch(url, {
        method: "POST", body: `data=${encodeURIComponent(overpassQuery(lat, lng))}`, signal: ctrl.signal, cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NSpace.live/1.0 (+https://nspace.live)", Accept: "*/*" },
      });
      if (!res.ok) {
        console.error("[osm] overpass status", res.status, new URL(url).host);
        continue;
      }
      const json = (await res.json()) as { elements?: OsmElement[] };
      if (Array.isArray(json.elements)) return summarize({ lat, lng }, json.elements);
    } catch (e) {
      console.error("[osm] overpass failed:", (e as Error)?.message, new URL(url).host);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
