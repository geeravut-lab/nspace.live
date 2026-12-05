import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navDeals, robots: { index: false } };
}

export default async function DealsPage() {
  if (!(await featureEnabled("deals"))) notFound();
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/deals");
  const sb = await supabaseServer();
  // RLS ให้ทีมงานอ่านได้ทุกดีล — หน้านี้แสดงเฉพาะดีลของฉัน
  const { data } = await sb.from("deals").select("id, owner_id, buyer_id, kind, status, deal_price_thb, commission_thb, created_at, listings(slug, title_th, title_en)")
    .or(`owner_id.eq.${user.id},buyer_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as { id: string; owner_id: string; kind: string; status: string; deal_price_thb: number | null; commission_thb: number | null; listings: { slug: string; title_th: string | null; title_en: string | null } | null }[];
  return (
    <>
      <BackLink pathname="/deals" t={t} />
      <PageHeader title={t.navDeals} desc={t.dl_desc} />
      <ul className="space-y-3" data-testid="deals">
        {rows.length === 0 && <li className="card p-4 text-muted" data-testid="deals-empty">{t.dl_empty}</li>}
        {rows.map((d) => (
          <li key={d.id} className="card overflow-hidden" data-testid="deal-row" data-status={d.status}>
            <Link href={`/deals/${d.id}`} className="block p-4 transition-colors hover:bg-primary-soft/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
              <p className="font-medium">{(lang === "th" ? d.listings?.title_th : d.listings?.title_en) ?? d.listings?.title_th ?? d.listings?.slug}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span>{d.owner_id === user.id ? t.dl_as_owner : t.dl_as_buyer}</span>
                <span>{t[`dl_dealkind_${d.kind}` as keyof typeof t] as string}</span>
                {d.deal_price_thb != null && <span className="tabular-nums">{formatThb(Number(d.deal_price_thb), lang)}</span>}
                <span className="rounded-full bg-surface-2 px-3 py-1 text-ink" data-testid="deal-status">{t[`dl_st_${d.status}` as keyof typeof t] as string}</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
