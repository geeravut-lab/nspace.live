import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { isStaffUser } from "@/lib/listings/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { DealPanel } from "@/components/deals/DealPanel";
import { formatThb } from "@/lib/listings/format";
import { fmt } from "@/lib/i18n/dict";
import { isUuid } from "@/lib/engage/server";
import { MAX_EVIDENCE } from "@/lib/deals/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navDeals, robots: { index: false } };
}

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || !(await featureEnabled("deals"))) notFound();
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/deals/${id}`)}`);
  const sb = await supabaseServer();
  const { data: d } = await sb.from("deals").select("*, listings(slug, title_th, title_en)").eq("id", id).maybeSingle(); // RLS: เจ้าของ/ผู้ซื้อ/ทีมงาน
  if (!d) notFound();
  const staff = (await isStaffUser(user.id)) || (await isAdminUser(user.id));
  const role = d.owner_id === user.id ? "owner" : d.buyer_id === user.id ? "buyer" : staff ? "staff" : null;
  if (!role) notFound();
  const l = d.listings as { slug: string; title_th: string | null; title_en: string | null } | null;
  const title = (lang === "th" ? l?.title_th : l?.title_en) ?? l?.title_th ?? l?.slug ?? "";
  const ev = (d.evidence ?? {}) as Record<string, string | number | null>;
  const thb = (n: number | null) => (n == null ? "—" : formatThb(Number(n), lang));
  const termsText = `${Number(d.terms_value).toLocaleString(lang === "th" ? "th-TH" : "en-US")} ${t[`dl_unit_${d.terms_kind}` as keyof typeof t] as string}`;
  let payStatus: string | null = null;
  if (d.payment_id && role === "owner") {
    const { data: p } = await supabaseAdmin().from("payments").select("status").eq("id", d.payment_id).maybeSingle();
    payStatus = p?.status ?? null;
  }
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink pathname={`/deals/${id}`} t={t} />
      <PageHeader title={title} desc={t[`dl_dealkind_${d.kind}` as keyof typeof t] as string} />
      <p className="mb-4 inline-block rounded-full bg-surface-2 px-3 py-1 text-sm" data-testid="deal-status" data-status={d.status}>{t[`dl_st_${d.status}` as keyof typeof t] as string}</p>
      {l?.slug && <p className="mb-4 text-sm"><Link href={`/p/${l.slug}`} className="text-primary underline">{t.dl_view_listing}</Link></p>}

      {d.review_note && d.status === "open" && <p role="note" className="card mb-4 border-gold/60 p-3 text-sm" data-testid="deal-returned">{t.dl_returned}: {d.review_note}</p>}
      {d.status === "cancelled" && d.cancel_reason && <p role="note" className="card mb-4 p-3 text-sm text-muted" data-testid="deal-cancel-note">{t.dl_cancel_reason}: {d.cancel_reason}</p>}

      <section className="card mb-4 p-4" data-testid="deal-terms">
        <h2 className="font-semibold">{t.dl_terms}</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">{t.dl_cc_kind}</dt><dd>{termsText}</dd></div>
          <div><dt className="text-muted">{t.dl_tail}</dt><dd>{fmt(t.dl_tail_until, { date: d.tail_until })}</dd></div>
          {d.deal_price_thb != null && <div><dt className="text-muted">{d.kind === "rent" ? t.dl_price_rent : t.dl_price_sale}</dt><dd className="tabular-nums">{thb(d.deal_price_thb)}</dd></div>}
          {d.completed_on && <div><dt className="text-muted">{t.dl_completed_on}</dt><dd>{d.completed_on}</dd></div>}
        </dl>
      </section>

      {role !== "buyer" && (
        <section className="card mb-4 p-4" data-testid="deal-evidence">
          <h2 className="font-semibold">{t.dl_evidence_title}</h2>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            <li>{t.dl_ev_lead}: {ev.lead_at ?? "—"}</li>
            <li>{t.dl_ev_chat}: {ev.chat_at ?? "—"}</li>
            <li>{t.dl_ev_viewings}: {Number(ev.viewings ?? 0)} ({ev.viewing_first ?? "—"})</li>
            <li>{t.dl_ev_offers}: {Number(ev.offers ?? 0)} ({ev.offer_first ?? "—"})</li>
          </ul>
          {role === "staff" && (d.evidence_paths as string[]).length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-3 text-sm">
              {(d.evidence_paths as string[]).map((_, i) => <li key={i}><a className="text-primary underline" href={`/api/deals/${id}/evidence?i=${i}`} target="_blank" rel="noopener noreferrer" data-testid="deal-file-link">{t.dl_view_file} #{i + 1}</a></li>)}
            </ul>
          )}
          {d.buyer_confirmed_at && <p className="mt-2 text-sm text-primary">{t.dl_buyer_confirmed}</p>}
        </section>
      )}

      {d.commission_thb != null && role !== "buyer" && (
        <section className="card mb-4 p-4" data-testid="deal-invoice">
          <h2 className="font-semibold">{t.dl_invoice_title}</h2>
          <dl className="mt-2 grid gap-1 text-sm tabular-nums">
            <div className="flex justify-between"><dt>{t.dl_inv_commission}</dt><dd>{thb(d.commission_thb)}</dd></div>
            {Number(d.agent_share_thb) > 0 && <div className="flex justify-between"><dt>{t.dl_inv_agent}</dt><dd>{thb(d.agent_share_thb)}</dd></div>}
            <div className="flex justify-between"><dt>{t.dl_inv_platform}</dt><dd>{thb(d.platform_thb)}</dd></div>
            <div className="flex justify-between"><dt>{t.dl_inv_vat}</dt><dd>{thb(d.vat_thb)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>{t.dl_inv_total}</dt><dd data-testid="deal-total">{thb(Number(d.platform_thb) + Number(d.vat_thb))}</dd></div>
          </dl>
          {role === "owner" && d.status === "invoiced" && d.payment_id && (
            <Link href={`/pay/${d.payment_id}`} className="btn btn-primary mt-3 min-h-10" data-testid="deal-pay">{payStatus === "awaiting_review" ? t.dl_pay_wait : t.dl_pay_now}</Link>
          )}
        </section>
      )}
      {role === "owner" && d.status === "review" && <p role="status" className="card mb-4 p-3 text-sm" data-testid="deal-review-wait">{t.dl_review_wait}</p>}

      {role !== "staff" || ["open", "review", "invoiced"].includes(d.status) ? (
        <DealPanel t={t} dealId={id} role={role} status={d.status} kind={d.kind} evidenceCount={(d.evidence_paths as string[]).length}
          price={d.deal_price_thb ? Number(d.deal_price_thb) : null} completedOn={d.completed_on} buyerConfirmed={Boolean(d.buyer_confirmed_at)} maxEvidence={MAX_EVIDENCE} today={today} />
      ) : null}
    </div>
  );
}
