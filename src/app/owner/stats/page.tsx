import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.st_title };
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export default async function StatsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/stats");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const { data: ls } = await sb.from("listings").select("id, slug, title_th, title_en, status").eq("owner_id", user.id).is("deleted_at", null).order("updated_at", { ascending: false }).limit(100);
  const listings = ls ?? [];
  const ids = listings.map((l) => l.id);
  const d30 = daysAgo(30);
  const d7 = daysAgo(7);
  const [views, favs, leads, viewings, offers] = ids.length
    ? await Promise.all([
        sb.from("listing_stats_daily").select("listing_id, day, views").in("listing_id", ids).gte("day", d30),
        sb.from("favorites").select("listing_id").in("listing_id", ids),
        sb.from("leads").select("listing_id").in("listing_id", ids),
        sb.from("viewings").select("listing_id").in("listing_id", ids),
        sb.from("price_offers").select("listing_id").in("listing_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const count = (rows: { listing_id: string }[] | null, id: string) => (rows ?? []).filter((r) => r.listing_id === id).length;
  const v30 = (id: string) => (views.data ?? []).filter((r) => r.listing_id === id).reduce((a, r) => a + r.views, 0);
  const v7 = (id: string) => (views.data ?? []).filter((r) => r.listing_id === id && r.day >= d7).reduce((a, r) => a + r.views, 0);
  const title = (l: (typeof listings)[number]) => (lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) || l.slug;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.st_title} desc={t.st_desc} />
      {listings.length === 0 ? <p className="card p-8 text-center text-muted" data-testid="st-empty">{t.st_none}</p> : (
        <ul className="space-y-3" data-testid="stats-list">
          {listings.map((l) => (
            <li key={l.id} className="card p-4" data-testid="stat-row" data-slug={l.slug}>
              <Link href={`/p/${l.slug}`} className="font-semibold text-primary hover:underline">{title(l)}</Link>
              <dl className="mt-3 grid grid-cols-3 gap-3 text-center text-sm md:grid-cols-6">
                {([[t.st_views7, v7(l.id), "views7"], [t.st_views30, v30(l.id), "views30"], [t.st_favs, count(favs.data, l.id), "favs"], [t.st_leads, count(leads.data, l.id), "leads"], [t.st_viewings, count(viewings.data, l.id), "viewings"], [t.st_offers, count(offers.data, l.id), "offers"]] as [string, number, string][]).map(([label, n, k]) => (
                  <div key={k}><dt className="text-xs text-muted">{label}</dt><dd className="font-display text-2xl font-bold" data-testid={`st-${k}`}>{n}</dd></div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm"><Link href="/owner/leads" className="text-primary hover:underline">{t.ld_see_leads}</Link></p>
    </div>
  );
}
