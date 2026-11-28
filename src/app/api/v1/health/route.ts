import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** GET /api/v1/health — ไม่ต้องใช้ key */
export function GET() { return NextResponse.json({ status: "ok", version: "v1", schema: "feng-shui-result.v1" }, { headers: { "Cache-Control": "no-store" } }); }
