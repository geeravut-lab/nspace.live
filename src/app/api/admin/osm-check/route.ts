import { NextResponse } from "next/server";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { OVERPASS_URLS, overpassQuery } from "@/lib/living/osm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** แอดมินเท่านั้น: ทดสอบเรียก Overpass จากเซิร์ฟเวอร์จริง รายงานสถานะ/เวลา/ข้อความ (ไม่มีข้อมูลส่วนตัว) */
export async function GET() {
  const user = await getUser();
  if (!user || !(await isAdminUser(user.id))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const out: unknown[] = [];
  for (const url of OVERPASS_URLS) {
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        method: "POST", body: `data=${encodeURIComponent(overpassQuery(13.7563, 100.5018))}`, cache: "no-store", signal: AbortSignal.timeout(25_000),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NSpace.live/1.0 (+https://nspace.live)", Accept: "*/*" },
      });
      const text = await res.text();
      out.push({ url, status: res.status, ms: Date.now() - t0, bytes: text.length, head: text.slice(0, 160) });
    } catch (e) {
      out.push({ url, error: (e as Error).message, ms: Date.now() - t0 });
    }
  }
  return NextResponse.json({ results: out });
}
