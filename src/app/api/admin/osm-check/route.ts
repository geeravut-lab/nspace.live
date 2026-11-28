import { NextResponse } from "next/server";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { CLASSES, OVERPASS_URLS, classQuery } from "@/lib/living/osm";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** แอดมินเท่านั้น: ทดสอบเรียก Overpass จากเซิร์ฟเวอร์จริงทีละประเภท รายงานสถานะ/เวลา/จำนวน (ไม่มีข้อมูลส่วนตัว) */
export async function GET() {
  const user = await getUser();
  if (!user || !(await isAdminUser(user.id))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const out: unknown[] = [];
  // ทีละคำค้น (ไม่ยิงขนาน — เซิร์ฟเวอร์สาธารณะตอบ 429 เมื่อมีคำขอพร้อมกันมาก)
  for (const [url, cls] of OVERPASS_URLS.flatMap((u) => CLASSES.map((c) => [u, c] as const))) {
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        method: "POST", body: `data=${encodeURIComponent(classQuery(cls, 13.7563, 100.5018))}`, cache: "no-store", signal: AbortSignal.timeout(9_000),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NSpace.live/1.0 (+https://nspace.live)", Accept: "*/*" },
      });
      const text = await res.text();
      let n: number | null = null;
      try { n = (JSON.parse(text) as { elements?: unknown[] }).elements?.length ?? null; } catch {}
      out.push({ host: new URL(url).host, cls, status: res.status, ms: Date.now() - t0, elements: n, head: res.ok ? undefined : text.slice(0, 120) });
    } catch (e) {
      out.push({ host: new URL(url).host, cls, error: (e as Error).message, ms: Date.now() - t0 });
    }
  }
  return NextResponse.json({ results: out });
}
