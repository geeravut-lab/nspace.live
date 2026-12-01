import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Dir = "asc" | "desc";
export const parseDir = (v: string | undefined): Dir => (v === "asc" ? "asc" : "desc");
export const parseDays = (v: string | undefined): number => ([7, 30, 90, 365].includes(Number(v)) ? Number(v) : 30);

const n = (v: unknown) => (v == null ? 0 : Number(v));
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await supabaseAdmin().rpc(fn, args);
  if (error) { console.error(`[usage-report] ${fn}`, error.code, error.message); throw new Error("err_report_failed"); }
  return (data ?? []) as T[];
}

export type RankRow = { key: string; hits: number; users: number; guests: number };
export async function usageRank(kind: "nav" | "tool", days: number, dir: Dir): Promise<RankRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_usage_rank", { p_kind: kind, p_days: days, p_dir: dir, p_limit: 100 });
  return r.map((x) => ({ key: String(x.key), hits: n(x.hits), users: n(x.users), guests: n(x.guests) }));
}

export type ListingRow = { id: string; slug: string; title: string; type: string; province: string | null; status: string; views: number; impressions: number; ctr: number | null; saves: number; saves7: number; chats: number; viewings: number; offers: number };
export async function listingRank(days: number, dir: Dir, limit = 50): Promise<ListingRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_listing_rank", { p_days: days, p_dir: dir, p_limit: limit });
  return r.map((x) => ({ id: String(x.listing_id), slug: String(x.slug), title: String(x.title), type: String(x.property_type), province: (x.province as string) ?? null, status: String(x.status), views: n(x.views), impressions: n(x.impressions), ctr: x.ctr == null ? null : Number(x.ctr), saves: n(x.saves), saves7: n(x.saves_7d), chats: n(x.chats), viewings: n(x.viewings), offers: n(x.offers) }));
}

export type TypeRow = { type: string; supply: number; views: number; impressions: number; saves: number; chats: number; viewings: number; offers: number; searches: number; score: number };
export async function typeInterest(days: number, dir: Dir): Promise<TypeRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_type_interest", { p_days: days, p_dir: dir });
  return r.map((x) => ({ type: String(x.property_type), supply: n(x.supply), views: n(x.views), impressions: n(x.impressions), saves: n(x.saves), chats: n(x.chats), viewings: n(x.viewings), offers: n(x.offers), searches: n(x.searches), score: n(x.score) }));
}

export type OfferRow = { offer: string; supply: number; views: number; saves: number; chats: number; viewings: number; offers: number; score: number };
export async function offerInterest(days: number, dir: Dir): Promise<OfferRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_offer_interest", { p_days: days, p_dir: dir });
  return r.map((x) => ({ offer: String(x.offer_type), supply: n(x.supply), views: n(x.views), saves: n(x.saves), chats: n(x.chats), viewings: n(x.viewings), offers: n(x.offers), score: n(x.score) }));
}

export type GapRow = { type: string; mode: string; province: string; band: string; searches: number; zero: number; supply: number; perListing: number };
export async function searchGap(days: number, dir: Dir): Promise<GapRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_search_gap", { p_days: days, p_dir: dir, p_limit: 100 });
  return r.map((x) => ({ type: String(x.ptype), mode: String(x.mode), province: String(x.province), band: String(x.band), searches: n(x.searches), zero: n(x.zero_results), supply: n(x.supply), perListing: n(x.demand_per_listing) }));
}

export type FunnelRow = { dim: string; views: number; saves: number; chats: number; viewings: number; offers: number; closed: number };
export async function funnelBy(days: number, by: "type" | "province", dir: Dir): Promise<FunnelRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_funnel_by", { p_days: days, p_by: by, p_dir: dir, p_limit: 60 });
  const rows = r.map((x) => ({ dim: String(x.dim), views: n(x.views), saves: n(x.saves), chats: n(x.chats), viewings: n(x.viewings), offers: n(x.offers), closed: n(x.closed) }));
  rows.sort((a, b) => (dir === "asc" ? a.views - b.views : b.views - a.views));
  return rows;
}

export type ResponseStats = { chats: number; replied: number; replyRate: number | null; medianMin: number | null; within1h: number; within24h: number; published: number; withLead: number; lead7: number; daysToLead: number | null; closed: number; daysToClose: number | null };
export async function responseStats(days: number): Promise<ResponseStats> {
  const { data, error } = await supabaseAdmin().rpc("admin_response_stats", { p_days: days });
  if (error) { console.error("[usage-report] response_stats", error.code); throw new Error("err_report_failed"); }
  const x = (data ?? {}) as Record<string, unknown>;
  const f = (v: unknown) => (v == null ? null : Number(v));
  return { chats: n(x.chats), replied: n(x.replied), replyRate: f(x.reply_rate_pct), medianMin: f(x.median_reply_min), within1h: n(x.within_1h), within24h: n(x.within_24h), published: n(x.listings_published), withLead: n(x.with_lead), lead7: n(x.lead_within_7d), daysToLead: f(x.avg_days_to_first_lead), closed: n(x.closed), daysToClose: f(x.avg_days_to_close) };
}

export type QualityRow = { dimension: string; bucket: string; listings: number; avgViews: number; leads: number; leadRate: number | null };
export async function qualityEffect(days: number): Promise<QualityRow[]> {
  const r = await rpc<Record<string, unknown>>("admin_quality_effect", { p_days: days });
  return r.map((x) => ({ dimension: String(x.dimension), bucket: String(x.bucket), listings: n(x.listings), avgViews: n(x.avg_views), leads: n(x.leads), leadRate: x.leads_per_100_views == null ? null : Number(x.leads_per_100_views) }));
}

/** CSV ปลอดภัยต่อสูตร Excel (ค่าที่ขึ้นต้นด้วย = + - @ ถูกนำหน้าด้วย ') */
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
