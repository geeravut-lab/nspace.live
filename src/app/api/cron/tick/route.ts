import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runTick } from "@/lib/automation/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return null; // ไม่ได้ตั้ง = ปิด (ห้ามเป็นปุ่มสาธารณะที่ส่งข้อความได้)
  const a = Buffer.from(req.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function handle(req: Request) {
  const ok = authorised(req);
  if (ok === null) return NextResponse.json({ error: "disabled" }, { status: 503 });
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const summary = await runTick();
  return NextResponse.json({ ok: true, summary }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = handle;
export const GET = handle;
