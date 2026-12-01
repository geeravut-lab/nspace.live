import { NextResponse, type NextRequest } from "next/server";
import { isNavKey, isToolKey } from "@/lib/usage/keys";
import { trackUsage } from "@/lib/usage/server";

export const dynamic = "force-dynamic";

// กันการยิงถี่จากต้นทางเดียว: นับในหน่วยความจำต่อ "ค่าแฮชบางส่วน" ของ IP ไม่เก็บลงฐานข้อมูล
type G = typeof globalThis & { __nsUsageRate?: Map<string, { w: number; n: number }> };
function limited(req: NextRequest): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const g = globalThis as G;
  const m = (g.__nsUsageRate ??= new Map());
  const w = Math.floor(Date.now() / 60_000);
  const cur = m.get(ip);
  if (!cur || cur.w !== w) { if (m.size > 5000) m.clear(); m.set(ip, { w, n: 1 }); return false; }
  cur.n += 1;
  return cur.n > 90;
}

/** รับสัญญาณใช้งานจากเบราว์เซอร์ (sendBeacon): { kind: "nav" | "tool", key } — คีย์ต้องอยู่ในรายการอนุญาตเท่านั้น */
export async function POST(req: NextRequest) {
  try {
    if (limited(req)) return new NextResponse(null, { status: 204 });
    const body = (await req.json().catch(() => null)) as { kind?: string; key?: string } | null;
    if (!body) return new NextResponse(null, { status: 204 });
    if (body.kind === "nav" && isNavKey(body.key)) await trackUsage({ kind: "nav", key: body.key });
    else if (body.kind === "tool" && isToolKey(body.key)) await trackUsage({ kind: "tool", key: body.key });
  } catch { /* ไม่ทำให้หน้าพัง */ }
  return new NextResponse(null, { status: 204 });
}
