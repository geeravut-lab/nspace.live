import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isUuid } from "@/lib/engage/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { ContractPanel } from "./ContractPanel";
import Link from "next/link";
import { featureEnabled } from "@/lib/flags/server";
import { canUseType, getType } from "@/lib/services/server";
import { isRequestable } from "@/lib/services/rules";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navContracts, robots: { index: false } };
}

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=/contracts/${id}`);
  if (!isUuid(id)) notFound();
  const sb = await supabaseServer(); // ผ่าน RLS: เห็นเฉพาะคู่สัญญา/เจ้าหน้าที่
  const { data: c } = await sb.from("contracts").select("*, listings(slug, title_th, title_en)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: invoices }, { data: repairs }] = await Promise.all([
    sb.from("rent_invoices").select("id, period, due_date, amount_thb, status").eq("contract_id", id).order("period"),
    sb.from("maintenance_requests").select("id, title, detail, status, cost_thb, created_at").eq("contract_id", id).order("created_at", { ascending: false }),
  ]);
  const role = c.owner_id === user.id ? "owner" : c.tenant_id === user.id ? "tenant" : "staff";
  const svcOn = role !== "staff" && (await featureEnabled("services"));
  const [hm, rm] = svcOn ? await Promise.all([getType("handyman"), getType("rental_mgmt")]) : [null, null];
  const hmOn = !!hm && isRequestable(hm) && (await canUseType(hm, user.id));
  const rmOn = !!rm && role === "owner" && c.status === "signed" && isRequestable(rm) && (await canUseType(rm, user.id));
  const openRepairs = (repairs ?? []).filter((r) => ["open", "in_progress"].includes(r.status as string));
  const l = c.listings as { slug: string; title_th: string | null; title_en: string | null } | null;
  return (
    <>
      <BackLink pathname="/contracts/[id]" t={t} />
      <PageHeader title={`${t.ctr_title} · ${(lang === "th" ? l?.title_th : l?.title_en) ?? l?.slug ?? ""}`} desc={t.ct_desc} />
      <section className="card p-5" data-testid="contract-terms" data-status={c.status}>
        <p className="inline-block rounded-full bg-surface-2 px-3 py-1 text-xs" data-testid="contract-status">{(t as Record<string, string>)[`ct_st_${c.status}`] ?? c.status}</p>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">{t.ct_rent}</dt><dd className="tabular-nums">{formatThb(Number(c.rent_thb), lang)} / {t.unit_month}</dd></div>
          <div><dt className="text-muted">{t.ct_deposit}</dt><dd className="tabular-nums">{formatThb(Number(c.deposit_thb), lang)}</dd></div>
          <div><dt className="text-muted">{t.ct_start}</dt><dd>{c.start_date}</dd></div>
          <div><dt className="text-muted">{t.ct_end}</dt><dd>{c.end_date}</dd></div>
          <div><dt className="text-muted">{t.ct_dueday}</dt><dd>{c.due_day}</dd></div>
          <div><dt className="text-muted">{t.ct_template}</dt><dd className="font-mono text-xs">{c.template_version}</dd></div>
        </dl>
        <ol className="mt-3 space-y-1 text-sm">
          <li data-testid="sig-owner">{t.ct_owner_sig}: {c.owner_signed_at ? `${c.owner_signed_name} · ${new Date(c.owner_signed_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok" })}` : "—"}</li>
          <li data-testid="sig-tenant">{t.ct_tenant_sig}: {c.tenant_signed_at ? `${c.tenant_signed_name} · ${new Date(c.tenant_signed_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok" })}` : "—"}</li>
          {c.terms_hash && <li className="break-all font-mono text-[11px] text-muted" data-testid="terms-hash">SHA-256 {c.terms_hash}</li>}
        </ol>
        {c.legal_review === "pending" && <p className="mt-3 rounded-xl border border-gold/60 bg-surface-2 p-3 text-xs" data-testid="legal-pending">{t.ct_legal_pending}</p>}
      </section>
      <ContractPanel t={t} lang={lang} role={role} contract={{ id: c.id, status: c.status }} invoices={(invoices ?? []).map((i) => ({ ...i, amount_thb: Number(i.amount_thb) }))} repairs={(repairs ?? []).map((r) => ({ ...r, cost_thb: r.cost_thb == null ? null : Number(r.cost_thb) }))} />
      {(hmOn && openRepairs.length > 0) || rmOn ? (
        <section className="card mt-5 p-5" data-testid="contract-services">
          <h2 className="font-semibold">{t.s12_ct_services}</h2>
          {hmOn && openRepairs.length > 0 && (
            <ul className="mt-3 divide-y divide-line text-sm">
              {openRepairs.map((r) => <li key={r.id as string} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1">{r.title as string}</span><Link href={`/services/handyman?repair=${r.id}`} className="btn btn-outline min-h-10 text-sm" data-testid="repair-call-handyman">{t.s12_ct_call_handyman}</Link></li>)}
            </ul>
          )}
          {rmOn && <p className="mt-3"><Link href={`/services/rental_mgmt?listing=${c.listing_id}`} className="btn btn-outline min-h-11" data-testid="contract-manage-cta">{t.s12_ct_manage}</Link></p>}
        </section>
      ) : null}
    </>
  );
}
