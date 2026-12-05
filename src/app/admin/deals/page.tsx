import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { fmt } from "@/lib/i18n/dict";
import { loadDealSettings } from "@/lib/deals/server";
import { commissionAmount, invoiceFor, isLeakCandidate, type CommissionKind } from "@/lib/deals/rules";
import { DealReviewRow } from "./DealReviewRow";
import { DealSettingsForm } from "./DealSettingsForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminDeals };
}
const TABS = ["review", "open", "invoiced", "paid", "cancelled"] as const;

export default async function AdminDealsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t, lang }, sp, s] = await Promise.all([getT(), searchParams, loadDealSettings()]);
  const status = (TABS as readonly string[]).includes(sp.status ?? "") ? sp.status! : "review";
  const admin = supabaseAdmin();
  const { data } = await admin.from("deals").select("id, listing_id, owner_id, buyer_id, kind, status, terms_kind, terms_value, platform_share_pct, deal_price_thb, completed_on, evidence_paths, buyer_confirmed_at, commission_thb, platform_thb, vat_thb, listings(slug, title_th, title_en)").eq("status", status).order("created_at", { ascending: true }).limit(100);
  const rows = (data ?? []) as unknown as { id: string; listing_id: string; kind: string; terms_kind: CommissionKind; terms_value: number; platform_share_pct: number; deal_price_thb: number | null; completed_on: string | null; evidence_paths: string[]; buyer_confirmed_at: string | null; commission_thb: number | null; platform_thb: number | null; vat_thb: number | null; listings: { slug: string; title_th: string | null; title_en: string | null } | null }[];

  // รายงาน "อาจหลุดระบบ": ลีดชนะ/ประกาศขายแล้ว-เช่าแล้ว ที่มีข้อตกลงค่านายหน้าแต่ไม่มีดีล
  const [{ data: comm }, { data: dealsAll }] = await Promise.all([
    admin.from("listing_commissions").select("listing_id").eq("status", "active").limit(500),
    admin.from("deals").select("listing_id, buyer_id").limit(2000),
  ]);
  const commIds = new Set((comm ?? []).map((c) => c.listing_id as string));
  const dealKeys = new Set((dealsAll ?? []).map((d) => `${d.listing_id}:${d.buyer_id}`));
  const dealListings = new Set((dealsAll ?? []).map((d) => d.listing_id as string));
  const ids = [...commIds];
  const [{ data: won }, { data: closed }] = ids.length ? await Promise.all([
    admin.from("leads").select("id, listing_id, buyer_id, stage, updated_at, listings(slug, title_th, title_en)").eq("stage", "won").in("listing_id", ids).limit(200),
    admin.from("listings").select("id, slug, title_th, title_en, status").in("status", ["sold", "rented"]).in("id", ids).limit(200),
  ]) : [{ data: [] }, { data: [] }];
  const leaks = [
    ...((won ?? []) as unknown as { id: string; listing_id: string; buyer_id: string; listings: { slug: string; title_th: string | null; title_en: string | null } | null }[])
      .filter((w) => isLeakCandidate({ leadStage: "won", hasDeal: dealKeys.has(`${w.listing_id}:${w.buyer_id}`), hasCommission: true }))
      .map((w) => ({ key: `l-${w.id}`, slug: w.listings?.slug ?? "", title: (lang === "th" ? w.listings?.title_th : w.listings?.title_en) ?? w.listings?.title_th ?? w.listings?.slug ?? "", why: t.dl_leak_won })),
    ...(closed ?? [])
      .filter((c) => isLeakCandidate({ listingStatus: c.status, hasDeal: dealListings.has(c.id), hasCommission: true }))
      .map((c) => ({ key: `s-${c.id}`, slug: c.slug, title: (lang === "th" ? c.title_th : c.title_en) ?? c.title_th ?? c.slug, why: t.dl_leak_closed })),
  ];

  return (
    <>
      <BackLink pathname="/admin/deals" t={t} />
      <PageHeader title={t.navAdminDeals} desc={t.dl_adm_desc} />
      <p role="note" className="card mb-4 border-gold/60 p-3 text-sm" data-testid="deal-legal-note">{t.dl_adm_legal}</p>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t.navAdminDeals}>
        {TABS.map((x) => <Link key={x} href={`/admin/deals?status=${x}`} aria-current={x === status ? "page" : undefined} className={`btn min-h-10 text-sm ${x === status ? "btn-primary" : "btn-outline"}`} data-testid={`deal-tab-${x}`}>{t[`dl_st_${x}` as keyof typeof t] as string}</Link>)}
      </nav>
      <ul className="space-y-3" data-testid="deal-queue">
        {rows.length === 0 && <li className="card p-4 text-muted" data-testid="deal-queue-empty">{t.aud_empty}</li>}
        {rows.map((d) => {
          const gross = d.deal_price_thb ? commissionAmount({ kind: d.terms_kind, value: Number(d.terms_value) }, Number(d.deal_price_thb)) : 0;
          const inv = invoiceFor(gross, Number(d.platform_share_pct), s.vatPct);
          const f = (n: number) => formatThb(n, lang);
          return (
            <li key={d.id} className="card p-4" data-testid="deal-item" data-id={d.id}>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/deals/${d.id}`} className="font-medium text-primary hover:underline" data-testid="deal-open-link">{(lang === "th" ? d.listings?.title_th : d.listings?.title_en) ?? d.listings?.title_th ?? d.listings?.slug}</Link>
                <span className="text-xs text-muted">{t[`dl_dealkind_${d.kind}` as keyof typeof t] as string}</span>
                {d.deal_price_thb != null && <span className="ml-auto tabular-nums">{f(Number(d.deal_price_thb))}</span>}
              </div>
              <p className="mt-1 text-xs text-muted">{d.completed_on ?? "—"} · {fmt(t.dl_adm_files, { n: d.evidence_paths.length })}{d.buyer_confirmed_at ? ` · ${t.dl_buyer_confirmed}` : ""}</p>
              {status === "review" && <DealReviewRow t={t} id={d.id} preview={fmt(t.dl_adm_computed, { commission: f(inv.commission), platform: f(inv.platform), vat: f(inv.vat), total: f(inv.total) })} />}
              {d.commission_thb != null && status !== "review" && <p className="mt-2 text-sm tabular-nums">{fmt(t.dl_adm_computed, { commission: f(Number(d.commission_thb)), platform: f(Number(d.platform_thb)), vat: f(Number(d.vat_thb)), total: f(Number(d.platform_thb) + Number(d.vat_thb)) })}</p>}
            </li>
          );
        })}
      </ul>

      <section className="mt-8" aria-labelledby="leak-h">
        <h2 id="leak-h" className="font-semibold">{t.dl_leak_title}</h2>
        <p className="mt-1 text-sm text-muted">{fmt(t.dl_leak_desc, { pct: s.leakEstimatePct })}</p>
        <ul className="mt-3 space-y-2" data-testid="leak-list">
          {leaks.length === 0 && <li className="card p-3 text-sm text-muted" data-testid="leak-empty">{t.dl_leak_empty}</li>}
          {leaks.map((l) => <li key={l.key} className="card p-3 text-sm" data-testid="leak-item"><Link href={`/p/${l.slug}`} className="text-primary hover:underline">{l.title}</Link> · <span className="text-muted">{l.why}</span></li>)}
        </ul>
      </section>

      <div className="mt-8"><DealSettingsForm t={t} initial={s} /></div>
    </>
  );
}
