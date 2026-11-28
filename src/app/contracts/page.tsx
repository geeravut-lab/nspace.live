import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navContracts, robots: { index: false } };
}

export default async function ContractsPage() {
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/contracts");
  const sb = await supabaseServer();
  const { data } = await sb.from("contracts").select("id, listing_id, owner_id, tenant_id, rent_thb, start_date, end_date, status, listings(slug, title_th, title_en)").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as { id: string; owner_id: string; tenant_id: string; rent_thb: number; start_date: string; end_date: string; status: string; listings: { slug: string; title_th: string | null; title_en: string | null } | null }[];
  return (
    <>
      <BackLink pathname="/contracts" t={t} />
      <PageHeader title={t.navContracts} desc={t.ct_desc} />
      <ul className="space-y-3" data-testid="contracts">
        {rows.length === 0 && <li className="card p-4 text-muted">{t.ct_empty}</li>}
        {rows.map((c) => (
          <li key={c.id} className="card flex flex-wrap items-center gap-3 p-4" data-testid="contract-row" data-status={c.status}>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{(lang === "th" ? c.listings?.title_th : c.listings?.title_en) ?? c.listings?.title_th ?? c.listings?.slug}</p>
              <p className="text-xs text-muted">{c.start_date} → {c.end_date} · {c.owner_id === user.id ? t.ct_as_owner : t.ct_as_tenant}</p>
            </div>
            <p className="tabular-nums">{formatThb(Number(c.rent_thb), lang)} / {t.unit_month}</p>
            <span className="rounded-full bg-surface-2 px-3 py-1 text-xs">{(t as Record<string, string>)[`ct_st_${c.status}`] ?? c.status}</span>
            <Link href={`/contracts/${c.id}`} className="btn btn-outline min-h-10 text-sm" data-testid="contract-open">{t.pay_open}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
