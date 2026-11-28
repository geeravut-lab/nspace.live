import { NextResponse } from "next/server";
import { collectHealth } from "@/lib/ops/health.server";
import { overall } from "@/lib/ops/health";

export const dynamic = "force-dynamic";

/** จุดตรวจสำหรับ uptime monitor ภายนอก — ไม่เปิดเผยตัวเลขภายใน: ok=200, วิกฤต=503 */
export async function GET() {
  try {
    const { metrics, raw } = await collectHealth();
    const o = overall(metrics);
    return NextResponse.json({ status: o === "crit" ? "degraded" : "ok", db: raw.dbMs < 3000 ? "ok" : "slow", cron: raw.cronAgeMin != null && raw.cronAgeMin <= 120 ? "ok" : "stale" }, { status: o === "crit" ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
