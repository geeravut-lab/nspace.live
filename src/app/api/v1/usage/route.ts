import { NextResponse } from "next/server";
import { authenticate } from "@/lib/api/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** GET /api/v1/usage — การใช้งานเดือนนี้ (ไม่นับเป็นการเรียกใช้) */
export async function GET(req: Request) {
  const a = await authenticate(req);
  if ("error" in a) return a.error;
  const month = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7) + "-01";
  const { data } = await supabaseAdmin().from("api_usage").select("endpoint, calls").eq("partner_id", a.partner.id).eq("month", month);
  const byEndpoint = Object.fromEntries((data ?? []).map((r) => [r.endpoint, r.calls]));
  const used = (data ?? []).reduce((s, r) => s + r.calls, 0);
  return NextResponse.json({ data: { month, used, included: a.partner.monthly_quota, hard_limit: a.partner.hard_limit, by_endpoint: byEndpoint } }, { headers: { "Cache-Control": "no-store" } });
}
