import type { MetadataRoute } from "next";
import { supabaseAdmin, hasAdminEnv } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = ["", "/search", "/terms", "/privacy", "/install"].map((p) => ({ url: `${SITE}${p}`, changeFrequency: "weekly", priority: p === "" ? 1 : 0.6 }));
  if (!hasAdminEnv()) return pages;
  const { data } = await supabaseAdmin().from("listings").select("slug, updated_at").in("status", ["published", "reserved"]).eq("off_market", false).is("deleted_at", null).order("updated_at", { ascending: false }).limit(5000);
  return [...pages, ...(data ?? []).map((l) => ({ url: `${SITE}/p/${l.slug}`, lastModified: l.updated_at, changeFrequency: "daily" as const, priority: 0.8 }))];
}
