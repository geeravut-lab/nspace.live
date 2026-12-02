import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/engage/server";
import { pickText } from "@/lib/listings/text";
import { repairBrief } from "./rules";

export type Prefill = { listingId: string; title: string; address: string; province: string; listingTitle: string; description?: string; fromReport?: boolean } | null;

/** ขอบริการจากหน้าทรัพย์: เติมชื่อ/ที่อยู่/จังหวัดจากประกาศที่เผยแพร่ (หรือประกาศของเจ้าของเอง) — ไม่เปิดเผยพิกัด/ที่อยู่ส่วนตัว */
export async function listingPrefill(id: string | undefined, userId: string | null, ui: "th" | "en" | "zh"): Promise<Prefill> {
  if (!isUuid(id)) return null;
  const { data: l } = await supabaseAdmin().from("listings").select("id, owner_id, status, deleted_at, title_th, title_en, title_zh, project_name, district, province").eq("id", id).maybeSingle();
  if (!l || l.deleted_at) return null;
  if (!["published", "reserved"].includes(l.status) && l.owner_id !== userId) return null;
  const title = pickText({ th: l.title_th, en: l.title_en, zh: l.title_zh }, ui) || "";
  return { listingId: l.id, title: title.slice(0, 120), address: [l.project_name, l.district].filter(Boolean).join(" · ").slice(0, 200), province: l.province ?? "", listingTitle: title };
}

/** ขอใบเสนอราคาซ่อมจากผลรายงานตรวจ: เติมรายการข้อพบสำคัญ (major/critical) ของรายงานของลูกค้าเอง */
export async function reportPrefill(id: string | undefined, userId: string | null): Promise<Prefill> {
  if (!isUuid(id) || !userId) return null;
  const admin = supabaseAdmin();
  const { data: o } = await admin.from("service_orders").select("id, customer_id, title, address, province, listing_id, status").eq("id", id).maybeSingle();
  if (!o || o.customer_id !== userId || !["ready_for_inspection", "accepted", "awaiting_retention", "warranty", "closed"].includes(o.status)) return null;
  const { data: fs } = await admin.from("service_findings").select("section, severity, title").eq("order_id", o.id).order("seq");
  const brief = repairBrief((fs ?? []) as { section: string; severity: string; title: string }[]);
  if (!brief) return null;
  return { listingId: (o.listing_id as string | null) ?? "", title: String(o.title).slice(0, 110), address: String(o.address ?? ""), province: String(o.province ?? ""), listingTitle: String(o.title), description: brief, fromReport: true };
}
