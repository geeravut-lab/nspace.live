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

/** คำค้นแยกตามประเภท: ใช้แท็กตรงตัว (ไม่ใช้ regex) + รัศมีพอเหมาะ + จำกัดจำนวน — เร็วและเบากว่าคำค้นรวมมากบนเซิร์ฟเวอร์ Overpass สาธารณะ */
const CLASS_TAGS: Record<Cls, { tags: string[]; radius: number }> = {
  transit: { tags: ["railway=station", "railway=subway_entrance", "public_transport=station", "highway=bus_stop"], radius: 1500 },
  school: { tags: ["amenity=school", "amenity=kindergarten", "amenity=university"], radius: 2000 },
  hospital: { tags: ["amenity=hospital", "amenity=clinic"], radius: 3500 },
  market: { tags: ["shop=supermarket", "shop=convenience", "shop=mall", "amenity=marketplace"], radius: 1500 },
  park: { tags: ["leisure=park", "leisure=garden"], radius: 2000 },
};
export const CLASSES = Object.keys(CLASS_TAGS) as Cls[];

export function classQuery(cls: Cls, lat: number, lng: number): string {
  const { tags, radius } = CLASS_TAGS[cls];
  const around = `(around:${radius},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const parts = tags.map((t) => { const [k, v] = t.split("="); return `nwr${around}[${k}=${v}];`; }).join("");
  return `[out:json][timeout:12];(${parts});out center tags 40;`;
}

export const OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

async function runQuery(query: string, deadline: number): Promise<OsmElement[] | null> {
  for (const url of OVERPASS_URLS) {
    const left = deadline - Date.now();
    if (left < 1500) break;
    try {
      const res = await fetch(url, {
        method: "POST", body: `data=${encodeURIComponent(query)}`, cache: "no-store", signal: AbortSignal.timeout(Math.min(left, 10_000)),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NSpace.live/1.0 (+https://nspace.live)", Accept: "*/*" },
      });
      if (!res.ok) { console.error("[osm] overpass status", res.status, new URL(url).host); continue; }
      const json = (await res.json()) as { elements?: OsmElement[] };
      if (Array.isArray(json.elements)) return json.elements;
    } catch (e) {
      console.error("[osm] overpass failed:", (e as Error)?.message, new URL(url).host);
    }
  }
  return null;
}

/** ดึงทีละประเภท (ขนานกัน) แล้วรวม — ประเภทที่ดึงไม่ได้ = ไม่มีข้อมูลของประเภทนั้น (ไม่เดา); ล้มทุกประเภท = null */
export async function fetchSurroundings(lat: number, lng: number, timeoutMs = 25_000): Promise<{ surroundings: Surroundings; failed: Cls[] } | null> {
  const deadline = Date.now() + timeoutMs;
  // ทีละคำค้น: เซิร์ฟเวอร์สาธารณะตอบ 429/502 เมื่อมีคำขอพร้อมกันมาก (ยืนยันจากการวินิจฉัยบน production)
  const results: { c: Cls; els: OsmElement[] | null }[] = [];
  for (const c of CLASSES) results.push({ c, els: await runQuery(classQuery(c, lat, lng), deadline) });
  const ok = results.filter((r) => r.els != null);
  if (!ok.length) return null;
  const s = summarize({ lat, lng }, ok.flatMap((r) => r.els as OsmElement[]));
  const failed = results.filter((r) => r.els == null).map((r) => r.c);
  return { surroundings: s, failed }; // ประเภทที่ไม่มีองค์ประกอบ = null (ไม่พบในรัศมี/ดึงไม่ได้ → "ไม่มีข้อมูล")
}
