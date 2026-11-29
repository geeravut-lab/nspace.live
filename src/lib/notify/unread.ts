import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** จำนวนการแจ้งเตือนที่ยังไม่อ่านของผู้ใช้ที่ล็อกอิน (ผ่าน RLS = เฉพาะของตัวเอง) — ผิดพลาด = 0 ไม่ล้มทั้งหน้า */
export async function unreadCount(): Promise<number> {
  try {
    const { count } = await (await supabaseServer()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    return count ?? 0;
  } catch { return 0; }
}

/** ผู้ใช้เปิดหน้าปลายทางเอง (เช่น เปิดแชต) → ทำเครื่องหมายแจ้งเตือนที่ชี้มาหน้านั้นว่าอ่านแล้ว */
export async function markReadByHref(userId: string, href: string): Promise<void> {
  try {
    await supabaseAdmin().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).eq("href", href).is("read_at", null);
  } catch (e) { console.error("[notifications] markReadByHref failed:", (e as Error)?.message); }
}
