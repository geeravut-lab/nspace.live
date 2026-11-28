// Geoapify Places API (ผู้ให้บริการที่มี SLA) → รูปแบบเดียวกับ OSM เพื่อใช้ summarize ร่วมกัน — ฟังก์ชันบริสุทธิ์ + fetch
import type { OsmElement } from "./osm";

type Feature = { properties?: { categories?: string[]; lat?: number; lon?: number; name?: string }; geometry?: { type?: string; coordinates?: number[] } };

/** หมวดของ Geoapify → แท็กแบบ OSM ที่ classify() เข้าใจ */
export function categoryToTags(categories: string[] | undefined): Record<string, string> | null {
  const c = categories ?? [];
  const has = (p: string) => c.some((x) => x === p || x.startsWith(p + "."));
  if (has("public_transport")) return { public_transport: "station" };
  if (has("education.school") || has("education.kindergarten") || has("education.university") || has("education.college")) return { amenity: "school" };
  if (has("healthcare.hospital")) return { amenity: "hospital" };
  if (has("healthcare.clinic_or_praxis") || has("healthcare.clinic")) return { amenity: "clinic" };
  if (has("commercial.supermarket")) return { shop: "supermarket" };
  if (has("commercial.convenience")) return { shop: "convenience" };
  if (has("commercial.shopping_mall")) return { shop: "mall" };
  if (has("commercial.marketplace")) return { amenity: "marketplace" };
  if (has("leisure.park")) return { leisure: "park" };
  return null;
}

export function mapGeoapify(json: unknown): OsmElement[] {
  const feats = (json as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(feats)) return [];
  const out: OsmElement[] = [];
  feats.forEach((f, i) => {
    const tags = categoryToTags(f.properties?.categories);
    const [lon, lat] = f.geometry?.coordinates ?? [f.properties?.lon, f.properties?.lat];
    if (!tags || typeof lat !== "number" || typeof lon !== "number") return;
    out.push({ type: "node", id: i, lat, lon, tags });
  });
  return out;
}

export const GEOAPIFY_GROUPS: { cats: string; radius: number }[] = [
  { cats: "public_transport", radius: 1500 },
  { cats: "education.school,education.kindergarten,education.university", radius: 2000 },
  { cats: "healthcare.hospital,healthcare.clinic_or_praxis", radius: 3500 },
  { cats: "commercial.supermarket,commercial.convenience,commercial.shopping_mall,commercial.marketplace", radius: 1500 },
  { cats: "leisure.park", radius: 2000 },
];

export function geoapifyUrl(group: { cats: string; radius: number }, lat: number, lng: number, key: string): string {
  const p = new URLSearchParams({
    categories: group.cats, filter: `circle:${lng.toFixed(5)},${lat.toFixed(5)},${group.radius}`, bias: `proximity:${lng.toFixed(5)},${lat.toFixed(5)}`, limit: "20", apiKey: key,
  });
  return `https://api.geoapify.com/v2/places?${p.toString()}`;
}

/** ดึงทุกกลุ่มขนานกัน (5 คำขอ/ทรัพย์) — คืน null ถ้าล้มทุกกลุ่ม (เช่น key ผิด/หมดโควตา) */
export async function fetchGeoapify(lat: number, lng: number, key: string, timeoutMs = 12_000): Promise<{ elements: OsmElement[]; failed: number; status: number[] } | null> {
  const res = await Promise.all(GEOAPIFY_GROUPS.map(async (g) => {
    try {
      const r = await fetch(geoapifyUrl(g, lat, lng, key), { cache: "no-store", signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
      if (!r.ok) return { ok: false, status: r.status, els: [] as OsmElement[] };
      return { ok: true, status: r.status, els: mapGeoapify(await r.json()) };
    } catch {
      return { ok: false, status: 0, els: [] as OsmElement[] };
    }
  }));
  const failed = res.filter((r) => !r.ok).length;
  if (failed === res.length) return null;
  return { elements: res.flatMap((r) => r.els), failed, status: res.map((r) => r.status) };
}
