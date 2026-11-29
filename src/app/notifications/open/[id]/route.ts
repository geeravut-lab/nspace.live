import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** เปิดการแจ้งเตือน: ทำเครื่องหมายว่าอ่านแล้ว (เฉพาะของผู้ใช้เอง) แล้วพาไปหน้าปลายทางที่เก็บไว้ในฐานข้อมูล (ไม่รับปลายทางจากพารามิเตอร์ → ไม่มี open redirect) */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent("/notifications")}`, req.url), 303);
  if (!UUID.test(id)) return NextResponse.redirect(new URL("/notifications", req.url), 303);
  const { data } = await (await supabaseServer()).from("notifications").select("id, href").eq("id", id).maybeSingle(); // RLS: เห็นเฉพาะของตัวเอง
  if (!data) return NextResponse.redirect(new URL("/notifications", req.url), 303);
  const up = await supabaseAdmin().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).is("read_at", null).select("id");
  if (up.error) console.error("[notifications] mark read failed:", up.error.code);
  const dest = typeof data.href === "string" && data.href.startsWith("/") && !data.href.startsWith("//") ? data.href : "/notifications";
  return NextResponse.redirect(new URL(dest, req.url), 303);
}
