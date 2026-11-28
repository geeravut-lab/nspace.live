import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function displayNames(ids: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const { data } = await supabaseAdmin().from("profiles").select("id, display_name").in("id", uniq);
  return new Map((data ?? []).map((p) => [p.id as string, (p.display_name as string | null) ?? ""]));
}

export async function listingTitles(ids: string[], lang: "th" | "en"): Promise<Map<string, { title: string; slug: string }>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const { data } = await supabaseAdmin().from("listings").select("id, slug, title_th, title_en").in("id", uniq);
  return new Map((data ?? []).map((l) => [l.id as string, { slug: l.slug as string, title: ((lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) as string | null) ?? l.slug }]));
}
