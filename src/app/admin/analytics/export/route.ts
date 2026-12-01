import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { funnelBy, listingRank, offerInterest, parseDays, parseDir, qualityEffect, searchGap, toCsv, typeInterest, usageRank } from "@/lib/usage/report";

export const dynamic = "force-dynamic";
const TABLES = ["a", "b", "c", "d", "e", "f1", "f4t", "f4p", "f6"] as const;

/** ส่งออก CSV ของตารางสถิติ — เฉพาะแอดมิน (คนอื่นได้ 404) + บันทึก audit ทุกครั้ง */
export async function GET(req: NextRequest) {
  const { user, isAdmin } = await getViewer();
  if (!user || !isAdmin) return new NextResponse("Not found", { status: 404 });
  const q = req.nextUrl.searchParams;
  const table = q.get("table") ?? "";
  if (!(TABLES as readonly string[]).includes(table)) return new NextResponse("Bad request", { status: 400 });
  const days = parseDays(q.get("days") ?? undefined);
  const dir = parseDir(q.get("dir") ?? undefined);
  let csv = "";
  try {
    if (table === "a") csv = toCsv(["menu", "hits", "signed_in_users", "guest_hits"], (await usageRank("nav", days, dir)).map((r) => [r.key, r.hits, r.users, r.guests]));
    else if (table === "e") csv = toCsv(["tool", "hits", "signed_in_users", "guest_hits"], (await usageRank("tool", days, dir)).map((r) => [r.key, r.hits, r.users, r.guests]));
    else if (table === "b") csv = toCsv(["slug", "type", "province", "status", "views", "impressions", "ctr_pct", "saves", "saves_7d", "chats", "viewings", "offers"], (await listingRank(days, dir, 200)).map((r) => [r.slug, r.type, r.province, r.status, r.views, r.impressions, r.ctr, r.saves, r.saves7, r.chats, r.viewings, r.offers]));
    else if (table === "c") csv = toCsv(["property_type", "score", "supply", "views", "impressions", "saves", "chats", "viewings", "offers", "searches"], (await typeInterest(days, dir)).map((r) => [r.type, r.score, r.supply, r.views, r.impressions, r.saves, r.chats, r.viewings, r.offers, r.searches]));
    else if (table === "d") csv = toCsv(["offer_type", "score", "supply", "views", "saves", "chats", "viewings", "offers"], (await offerInterest(days, dir)).map((r) => [r.offer, r.score, r.supply, r.views, r.saves, r.chats, r.viewings, r.offers]));
    else if (table === "f1") csv = toCsv(["property_type", "mode", "province", "price_band", "searches", "zero_results", "supply", "searches_per_listing"], (await searchGap(days, dir)).map((r) => [r.type, r.mode, r.province, r.band, r.searches, r.zero, r.supply, r.perListing]));
    else if (table === "f4t" || table === "f4p") csv = toCsv([table === "f4t" ? "property_type" : "province", "views", "saves", "chats", "viewings", "offers", "closed"], (await funnelBy(days, table === "f4t" ? "type" : "province", dir)).map((r) => [r.dim, r.views, r.saves, r.chats, r.viewings, r.offers, r.closed]));
    else csv = toCsv(["dimension", "bucket", "listings", "avg_views", "enquiries", "enquiries_per_100_views"], (await qualityEffect(days)).map((r) => [r.dimension, r.bucket, r.listings, r.avgViews, r.leads, r.leadRate]));
  } catch { return new NextResponse("Report failed", { status: 500 }); }
  await audit({ by: user.id, role: "admin", action: "analytics.export", entity: "usage_events", detail: { table, days, dir } });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="nspace-${table}-${days}d.csv"`, "Cache-Control": "no-store" } });
}
