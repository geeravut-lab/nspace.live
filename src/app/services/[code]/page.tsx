import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { canUseType, getType, typeDesc, typeName } from "@/lib/services/server";
import { RequestForm } from "@/components/services/CustomerPanels";
import { ReferralForm } from "@/components/services/ReferralPanels";
import { refKindOf } from "@/lib/referrals/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { auspiciousPrefill, listingPrefill, repairPrefill, reportPrefill } from "@/lib/services/prefill";
import Link from "next/link";
import { bangkokToday } from "@/lib/services/rules";
import { isVisitFlow, hasReport, parseOptions } from "@/lib/services/rules";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const [{ ui }, type] = await Promise.all([getT(), getType(code)]);
  return type && type.audience !== "pilot" ? { title: typeName(type, ui), description: typeDesc(type, ui) ?? undefined } : { title: "404" };
}

export default async function ServicePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ listing?: string; from?: string; price?: string; amount?: string; term?: string; repair?: string; date?: string }> }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang, ui }, user, type] = await Promise.all([getT(), getUser(), getType(code)]);
  if (!type || !(await canUseType(type, user?.id ?? null))) notFound();
  const prefill = (await reportPrefill(sp.from, user?.id ?? null)) ?? (type.code === "handyman" ? await repairPrefill(sp.repair, user?.id ?? null) : null) ?? (type.code === "housewarming" ? auspiciousPrefill(sp.date, bangkokToday()) : null) ?? (await listingPrefill(sp.listing, user?.id ?? null, ui));
  const auspiciousOn = type.code === "housewarming" && (await featureEnabled("feng_shui"));
  const refKind = type.flow === "referral" ? refKindOf(type.code) : null;
  const partners = refKind && type.active ? ((await supabaseAdmin().from("referral_partners").select("id, name").eq("kind", refKind).eq("active", true).order("name")).data ?? []).map((x) => ({ id: x.id as string, name: x.name as string })) : [];
  const q = (v?: string) => (v && /^[0-9.]{1,14}$/.test(v) ? v : "");
  const visit = isVisitFlow(type.flow);
  const priced = visit && type.base_price != null && type.base_price > 0;
  const phases = Array.isArray(type.phases) ? (type.phases as { th: string; en: string; weight: number }[]) : [];
  const check = Array.isArray(type.checklist) ? (type.checklist as { th: string; en: string }[]) : [];
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10" data-testid="service-detail" data-code={type.code}>
      <BackLink pathname="/services" t={t} />
      <PageHeader title={typeName(type, ui)} desc={typeDesc(type, ui) ?? undefined} />
      {!type.active || (visit && !priced) || (type.flow === "referral" && !refKind) ? (
        <p className="card p-5" data-testid="svc-soon">{t.s12_coming_soon_detail}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <section className="card p-5 md:p-6" aria-labelledby="req-h">
            <h2 id="req-h" className="font-display text-xl font-semibold">{t.s12_req_heading}</h2>
            {auspiciousOn && <p className="mt-2 text-sm"><Link href="/auspicious?purpose=move_in" className="font-medium text-primary underline" data-testid="svc-ausp-link">{t.s12_ausp_pick}</Link></p>}
            <div className="mt-4">{refKind ? (user ? <ReferralForm t={t} code={type.code} kind={refKind} partners={partners} listingId={prefill?.listingId || undefined} prefill={{ price: q(sp.price), amount: q(sp.amount), term: q(sp.term) }} /> : <a href={`/login?next=/services/${type.code}`} className="btn btn-primary min-h-11" data-testid="svc-login">{t.s12_login_to_request}</a>) : <RequestForm t={t} lang={lang} code={type.code} signedIn={!!user} prefill={prefill} price={visit ? { mode: type.price_mode, base: type.base_price, visits: type.visits, every: type.visit_every_days, flow: type.flow, options: parseOptions(type.options), unit: ui === "th" ? type.unit_th : type.unit_en } : undefined} />}</div>
          </section>
          {refKind ? (
            <aside className="space-y-4"><section className="card p-4"><h2 className="font-semibold">{t.s12_how_it_works}</h2><ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{[1, 2, 3, 4].map((n) => <li key={n}>{(t as Record<string, string>)[`s12_refstep_${n}`]}</li>)}</ol></section><section className="card p-4"><p className="text-sm">{t.s12_ref_disclaimer}</p></section></aside>
          ) : (
          <aside className="space-y-4">
            <section className="card p-4"><h2 className="font-semibold">{t.s12_how_it_works}</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{(visit ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]).map((n) => <li key={n}>{(t as Record<string, string>)[`${visit ? (hasReport(type) ? "s12_vflowstep_r" : "s12_vflowstep") : "s12_flowstep"}_${n}`]}</li>)}</ol>
            </section>
            <section className="card p-4"><h2 className="font-semibold">{t.s12_terms_title}</h2>
              {visit ? <ul className="mt-2 space-y-1 text-sm"><li>{t.s12_vterm_pay}</li>{type.warranty_days > 0 && <li>{t.s12_term_warranty}: <b>{type.warranty_days} {t.s12_days}</b></li>}<li>{t.s12_term_daily}: <b>{type.min_photos}</b> {t.s12_photos_per_day}</li></ul> : (
              <ul className="mt-2 space-y-1 text-sm">
                <li>{t.s12_term_deposit}: <b>{type.deposit_pct}%</b> · {t.s12_ms_progress}: <b>{type.progress_pct}%</b> · {t.s12_ms_handover}: <b>{type.handover_pct}%</b> · {t.s12_ms_retention}: <b>{type.retention_pct}%</b></li>
                <li>{t.s12_term_warranty}: <b>{type.warranty_days} {t.s12_days}</b></li>
                <li>{t.s12_term_daily}: <b>{type.min_photos}</b> {t.s12_photos_per_day}</li>
              </ul>)}
              <p className="mt-2 text-xs text-muted">{t.s12_terms_note}</p>
            </section>
            {phases.length > 0 && <section className="card p-4"><h2 className="font-semibold">{t.s12_phases_title}</h2><ul className="mt-2 space-y-1 text-sm">{phases.map((p, i) => <li key={i}>{i + 1}. {ui === "th" ? p.th : p.en} <span className="text-muted">({p.weight}%)</span></li>)}</ul></section>}
            {check.length > 0 && <section className="card p-4"><h2 className="font-semibold">{hasReport(type) ? t.s12_report_sections_title : t.s12_checklist_title}</h2><ul className="mt-2 space-y-1 text-sm">{check.map((c, i) => <li key={i}>☑ {ui === "th" ? c.th : c.en}</li>)}</ul></section>}
          </aside>
          )}
        </div>
      )}
    </div>
  );
}
