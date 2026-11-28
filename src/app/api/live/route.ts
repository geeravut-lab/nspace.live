import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** ทางสำรองของ Live sync: ลายนิ้วมือ "ตัวเลข+เวลา" เท่านั้น (ไม่มีชื่อ/ข้อความ) ผ่าน RLS ของผู้ใช้เอง — เปลี่ยน = ให้หน้า refresh */
export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const [{ count, data: latest }, { count: msgs }] = await Promise.all([
    sb.from("notifications").select("created_at", { count: "exact" }).is("read_at", null).order("created_at", { ascending: false }).limit(1),
    sb.from("messages").select("id", { count: "exact", head: true }),
  ]);
  const t = `n${count ?? 0}@${latest?.[0]?.created_at ?? "-"}|m${msgs ?? 0}`;
  return NextResponse.json({ t }, { headers: { "Cache-Control": "no-store" } });
}
