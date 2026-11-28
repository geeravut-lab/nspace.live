import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** ให้ access token ปัจจุบันแก่ socket ของ Live sync (client ของ socket ไม่แตะคุกกี้/ไม่รีเฟรช session เอง) */
export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser(); // getUser ยืนยันกับ Auth server และรีเฟรชคุกกี้ตามปกติ
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return NextResponse.json({ error: "no_session" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ token, userId: user.id }, { headers: { "Cache-Control": "no-store" } });
}
