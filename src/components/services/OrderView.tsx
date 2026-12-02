import Link from "next/link";
import type { ReactNode } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import { PROVINCES } from "@/lib/geo/provinces";
import { canLog, contactsHidden, hasReport, isFinal, isVisitFlow, needsSummary, usesFiles, parseChecklist, reportCoverage, STEPPER, stepIndex, VISIT_STEPPER, visitStepIndex } from "@/lib/services/rules";
import { buildContractBody, buildVisitContractBody } from "@/lib/services/contract";
import type { Bundle } from "@/lib/services/bundle";
import { typeName, type OrderRow, type SignedMedia, type Viewer } from "@/lib/services/server";
import { CommentForm } from "./CommentForm";
import { PhotoUploader } from "./PhotoUploader";
import { CancelOrder, ChangeDecision, DisputeForm, InspectionChecklist, QuoteDecision, ReviewForm, SignOff, WarrantyForm } from "./CustomerPanels";
import { ReportDashboard } from "./ReportDashboard";
import { DeliverableDelete } from "./VisitPanels";
import { DeliverablesPanel, RecheckRow, RequestRecheck, ConfirmDelivery, DeliverVisit, FindingForm, FindingTools, VisitAccept, VisitBooking } from "./VisitPanels";
import { ChangeForm, CancelChange, ClaimResolve, DefectFix, LogForm, QuoteForm, ReadyButton, ResubmitButton, StartWork, SurveyForm } from "./ProviderPanels";

const baht = (n: number, lang: "th" | "en") => `฿${Number(n).toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
const dt = (s: string | null, lang: "th" | "en") => (s ? new Date(s).toLocaleString(lang === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }) : "—");
const day = (s: string | null, lang: "th" | "en") => (s ? new Date(s + (s.length === 10 ? "T00:00:00Z" : "")).toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { dateStyle: "medium", timeZone: "UTC" }) : "—");
const T = (t: Dict, k: string) => (t as Record<string, string>)[k] ?? k;

function Section({ id, title, children, testId, tone }: { id?: string; title: string; children: ReactNode; testId?: string; tone?: "gold" }) {
  return (
    <section id={id} className={`card p-4 md:p-5 ${tone === "gold" ? "border-gold" : ""}`} data-testid={testId} aria-labelledby={id ? `${id}-h` : undefined}>
      <h2 id={id ? `${id}-h` : undefined} className="font-display text-xl font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** วงล้อ % ความคืบหน้า (CSS conic — ไม่ต้องใช้ JS) */
export function Ring({ pct, size = 72, label }: { pct: number; size?: number; label?: string }) {
  return (
    <div className="grid place-items-center rounded-full" style={{ width: size, height: size, background: `conic-gradient(var(--c-primary) ${pct * 3.6}deg, var(--c-line) 0)` }} role="img" aria-label={label ?? `${pct}%`}>
      <div className="grid place-items-center rounded-full bg-surface font-bold" style={{ width: size - 14, height: size - 14, fontSize: size / 4.2 }} data-testid="svc-ring">{pct}%</div>
    </div>
  );
}

function Stepper({ t, status, visit }: { t: Dict; status: string; visit?: boolean }) {
  const cur = visit ? visitStepIndex(status) : stepIndex(status);
  const STEPS: readonly string[] = visit ? VISIT_STEPPER : STEPPER;
  return (
    <ol className="flex items-start gap-0 overflow-x-auto pb-1" tabIndex={0} aria-label={t.s12_stepper} data-testid="svc-stepper" data-step={cur}>
      {STEPS.map((s, i) => (
        <li key={s} className="flex min-w-[4.5rem] flex-1 flex-col items-center text-center" aria-current={i === cur ? "step" : undefined}>
          <div className="flex w-full items-center">
            <span className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : i <= cur ? "bg-primary" : "bg-line"}`} />
            <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i < cur ? "bg-primary text-on-primary" : i === cur ? "bg-gold text-navy-deep ring-4 ring-gold-light/60" : "bg-line text-muted"}`}>{i < cur ? "✓" : i + 1}</span>
            <span className={`h-0.5 flex-1 ${i === STEPS.length - 1 ? "bg-transparent" : i < cur ? "bg-primary" : "bg-line"}`} />
          </div>
          <span className={`mt-1 text-[11px] leading-tight ${i === cur ? "font-semibold" : "text-muted"}`}>{T(t, `${visit ? "s12_vstep" : "s12_step"}_${s}`)}</span>
        </li>
      ))}
    </ol>
  );
}

/** กราฟ แผน vs จริง */
function ProgressChart({ t, series, today }: { t: Dict; series: Bundle["series"]; today: string }) {
  if (series.length < 2) return null;
  const W = 320, H = 150, L = 30, B = 20, Tp = 6, R = 6;
  const n = series.length;
  const x = (i: number) => L + ((W - L - R) * i) / (n - 1);
  const y = (v: number) => Tp + (H - Tp - B) * (1 - v / 100);
  const plan = series.map((p, i) => `${x(i).toFixed(1)},${y(p.planned).toFixed(1)}`).join(" ");
  const act = series.filter((p) => p.actual !== null).map((p) => `${x(series.indexOf(p)).toFixed(1)},${y(p.actual as number).toFixed(1)}`).join(" ");
  const last = [...series].reverse().find((p) => p.actual !== null);
  const planNow = series.find((p) => p.date === today)?.planned ?? series[series.length - 1].planned;
  const tickIdx = [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <figure data-testid="svc-chart" data-actual={last?.actual ?? 0} data-planned={planNow}>
      <figcaption className="text-sm font-semibold">{fmt(t.s12_chart_title, { actual: last?.actual ?? 0, planned: planNow })}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={fmt(t.s12_chart_title, { actual: last?.actual ?? 0, planned: planNow })} className="mt-1 h-auto w-full max-w-md">
        {[0, 25, 50, 75, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--c-line)" /><text x={L - 4} y={y(v) + 3} textAnchor="end" fontSize="8" fill="var(--c-muted)">{v}%</text></g>)}
        {tickIdx.map((i) => <text key={i} x={x(i)} y={H - 5} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="8" fill="var(--c-muted)">{series[i].date.slice(5)}</text>)}
        <polyline points={plan} fill="none" stroke="var(--c-gold-deep)" strokeWidth="2" strokeDasharray="5 4" />
        {act && <polyline points={act} fill="none" stroke="var(--c-primary)" strokeWidth="2.6" strokeLinejoin="round" />}
      </svg>
      <div className="mt-1 flex gap-4 text-xs text-muted"><span><i className="mr-1 inline-block h-0.5 w-5 align-middle" style={{ borderTop: "2px dashed var(--c-gold-deep)" }} />{t.s12_chart_plan}</span><span><i className="mr-1 inline-block h-0.5 w-5 bg-primary align-middle" />{t.s12_chart_actual}</span></div>
    </figure>
  );
}

function Photos({ items, label }: { items: SignedMedia[]; label?: string }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" aria-label={label} data-testid="svc-photos">
      {items.map((m) => (
        <li key={m.id}>
          <a href={m.url} target="_blank" rel="noreferrer" className="block" aria-label={m.caption ?? label ?? "photo"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url} alt={m.caption ?? ""} loading="lazy" className="aspect-square w-full rounded-lg border border-line object-cover" />
          </a>
        </li>
      ))}
    </ul>
  );
}

const pill = (cls: string, text: string, testId?: string) => <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`} data-testid={testId}>{text}</span>;

export type ViewProps = { t: Dict; lang: "th" | "en"; ui: string; order: OrderRow; viewer: Viewer; b: Bundle; userId: string; customerName: string | null; repairHref?: string | null };

export function OrderView({ t, lang, ui, order, viewer, b, userId, customerName, repairHref = null }: ViewProps) {
  const final = isFinal(order.status);
  const hide = contactsHidden(order.status);
  const provPath = `/provider/${order.id}`;
  const quote = b.quotes.find((q) => q.status === "submitted") ?? null;
  const stepIdx = stepIndex(order.status);
  const planNow = b.series.find((p) => p.date === b.today)?.planned ?? null;
  const late = planNow !== null && order.progress + 10 < planNow && ["in_progress", "rework"].includes(order.status);
  const acceptedQuote = b.quotes.find((q) => q.status === "accepted") ?? null;
  const total = Number(order.total_thb ?? 0);
  const paid = b.milestones.filter((m) => m.status === "paid").reduce((s, m) => s + Number(m.amount_thb), 0);
  const prov = b.provider;

  const visit = !!b.type && isVisitFlow(b.type.flow);
  const withReport = !!b.type && hasReport(b.type);
  const withFiles = !!b.type && usesFiles(b.type);
  const summaryNeeded = !!b.type && needsSummary(b.type);
  const tplRows = b.type ? parseChecklist(b.type.checklist) : [];
  const secLabel = (sec: string) => { const r = tplRows.find((x) => x.th === sec); return r ? (ui === "th" ? r.th : r.en) : sec; };
  const vKey = `s12_vnext_${viewer}_${order.status}`;
  const next = visit && (t as Record<string, string>)[vKey] ? T(t, vKey) : T(t, `s12_next_${viewer}_${order.status}`);
  const cancellable = ["requested", "matched", "survey", "quoted"].includes(order.status) || (visit && order.status === "awaiting_deposit" && !order.signed_at);
  const startMin = b.today;
  const bookingPreview = viewer === "customer" && visit && order.status === "awaiting_deposit" && !order.signed_at && b.type && order.start_date && order.end_date
    ? buildVisitContractBody(t, { orderTitle: order.title, typeName: typeName(b.type, ui), address: order.address, total: total, startDate: order.start_date, endDate: order.end_date, warrantyDays: Number(order.warranty_days ?? 0), phases: b.phases.map((p) => ({ title: p.title, weight: p.weight })), baht: (n) => baht(n, lang), reportBased: withReport })
    : "";
  return (
    <div className="space-y-5" data-testid="svc-order" data-status={order.status} data-viewer={viewer} data-progress={order.progress}>
      {/* ───── หัวใบงาน ───── */}
      <section className="card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">{b.type ? typeName(b.type, ui) : order.service_code}</p>
            <h1 className="font-display text-2xl font-semibold md:text-3xl" data-testid="svc-title">{order.title}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              {pill("bg-gold-light/60 text-navy", T(t, `s12_st_${order.status}`), "svc-status")}
              {order.needs_coordinator && pill("border border-danger bg-surface text-danger", t.s12_needs_coordinator, "svc-needs-coord")}
              {late && pill("border border-warning bg-surface text-warning", t.s12_late)}
            </p>
          </div>
          {["in_progress", "rework", "ready_for_inspection", "accepted", "awaiting_retention", "warranty", "closed"].includes(order.status) && <Ring pct={order.progress} size={84} label={t.s12_progress} />}
        </div>
        <div className="mt-4"><Stepper t={t} status={order.status} visit={visit} /></div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {viewer !== "customer" && customerName && <Fact k={t.s12_f_customer} v={customerName} />}
          {viewer === "customer" && <Fact k={t.s12_f_provider} v={prov ? `${prov.name}${prov.is_house ? ` · ${t.s12_house}` : ""}${prov.rating_count ? ` · ★ ${Number(prov.rating_avg).toFixed(1)} (${prov.rating_count})` : ""}` : t.s12_f_pending_match} testId="svc-provider" />}
          <Fact k={t.s12_f_address} v={[order.address, order.province ? (lang === "en" ? PROVINCES.find((p) => p.key === order.province)?.en : PROVINCES.find((p) => p.key === order.province)?.th) : null].filter(Boolean).join(" · ") || "—"} />
          {order.survey_at && <Fact k={t.s12_f_survey} v={dt(order.survey_at, lang)} />}
          {order.start_date && <Fact k={t.s12_f_period} v={`${day(order.start_date, lang)} → ${day(order.end_date, lang)}`} />}
          {total > 0 && <Fact k={t.s12_f_total} v={`${baht(total, lang)} · ${t.s12_paid}: ${baht(paid, lang)}`} testId="svc-total" />}
          {order.options?.length > 0 && <Fact k={t.s12_f_options} v={order.options.map((o) => (lang === "en" ? o.en : o.th)).join(" · ")} testId="svc-options" />}
          {order.repair_id && <Fact k={t.s12_f_repair} v={t.s12_f_repair_v} testId="svc-repair-link" />}
          {order.units != null && <Fact k={t.s12_f_units} v={String(order.units)} />}
          {order.warranty_until && <Fact k={t.s12_f_warranty_until} v={day(order.warranty_until, lang)} />}
          {order.desired_date && stepIdx < 3 && <Fact k={t.s12_f_desired} v={day(order.desired_date, lang)} />}
        </dl>
        {order.description && <p className="mt-3 whitespace-pre-line rounded-xl bg-surface-2 p-3 text-sm">{order.description}</p>}
        <Photos items={b.requestPhotos} label={t.s12_request_photos} />
        {viewer === "customer" && ["requested", "matched", "survey", "quoted"].includes(order.status) && <div className="mt-3"><PhotoUploader t={t} orderId={order.id} kind="request" label={t.s12_add_photos} testId="svc-req-photo" /></div>}
      </section>

      {b.rental && (
        <Section id="svc-rental" title={t.s12_rm_title} testId="svc-rental">
          <p className="text-sm text-muted">{t.s12_rm_note}</p>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <Fact k={t.s12_rm_rent} v={`${baht(b.rental.rent, lang)} / ${t.s12_rm_month}`} />
            <Fact k={t.s12_rm_due_day} v={String(b.rental.due_day)} />
            <Fact k={t.s12_rm_lease} v={`${day(b.rental.start, lang)} → ${day(b.rental.end, lang)}`} />
          </dl>
          <h3 className="mt-4 text-sm font-semibold">{t.s12_rm_invoices}</h3>
          <ul className="mt-1 divide-y divide-line text-sm" data-testid="svc-rental-invoices">
            {b.rental.invoices.length === 0 && <li className="py-2 text-muted">{t.s12_rm_no_invoices}</li>}
            {b.rental.invoices.map((i) => <li key={i.period} className="flex flex-wrap items-center gap-2 py-2" data-status={i.status}><span className="flex-1">{day(i.period, lang)} · {t.s12_rm_due} {day(i.due_date, lang)}</span><span className="tabular-nums">{baht(i.amount, lang)}</span>{pill(i.status === "paid" ? "bg-primary-soft text-primary" : i.status === "void" ? "bg-surface-2 text-muted" : i.due_date < b.today ? "border border-danger bg-surface text-danger" : "bg-gold-light/60 text-navy", i.status === "issued" && i.due_date < b.today ? t.s12_rm_overdue : T(t, `s12_rm_inv_${i.status}`))}</li>)}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">{t.s12_rm_repairs}</h3>
          <ul className="mt-1 text-sm" data-testid="svc-rental-repairs">
            {b.rental.repairs.length === 0 && <li className="text-muted">{t.s12_rm_no_repairs}</li>}
            {b.rental.repairs.map((r, i) => <li key={i}>• {r.title} <span className="text-xs text-muted">({T(t, `s12_rm_rep_${r.status}`)})</span></li>)}
          </ul>
        </Section>
      )}

      {/* ───── ตอนนี้ต้องทำอะไร ───── */}
      {!final && (
        <section className="rounded-2xl border border-gold bg-gold-light/30 p-4" data-testid="svc-next" role="status">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink">{t.s12_next_title}</p>
          <p className="mt-1 font-medium">{next}</p>
          {viewer === "provider" && order.status === "scheduled" && <div className="mt-3"><StartWork t={t} orderId={order.id} /></div>}
        </section>
      )}

      {/* ───── บอกตรงๆ ถ้ายังไม่มีรายงานรายวัน ───── */}
      {b.missingDates.length > 0 && (
        <p className="rounded-2xl border border-warning/50 bg-warning/10 p-3 text-sm" role="status" data-testid="svc-missing-log">{fmt(t.s12_missing_log, { dates: b.missingDates.slice(-3).map((d) => day(d, lang)).join(", ") })}</p>
      )}

      {/* ───── ผู้ให้บริการ: ขั้นรับงาน / ประเมิน ───── */}
      {viewer === "provider" && visit && order.status === "matched" && (
        <Section id="svc-visit-accept" title={t.s12_visit_accept_title} testId="svc-visit-accept-section"><p className="mb-3 text-sm">{fmt(t.s12_visit_accept_hint, { total: baht(total, lang) })}</p><VisitAccept t={t} orderId={order.id} minDate={startMin} /></Section>
      )}
      {viewer === "customer" && bookingPreview && (
        <Section id="svc-visit-book" title={t.s12_visit_book_title} testId="svc-visit-book-section" tone="gold"><p className="mb-3 text-sm">{fmt(t.s12_visit_book_hint, { total: baht(total, lang) })}</p><VisitBooking t={t} orderId={order.id} preview={bookingPreview} /></Section>
      )}
      {viewer === "provider" && !visit && ["matched", "survey"].includes(order.status) && (
        <Section id="svc-survey" title={t.s12_survey_title} testId="svc-survey-section"><SurveyForm t={t} orderId={order.id} current={order.survey_at} /></Section>
      )}
      {viewer === "provider" && order.status === "survey" && b.type && (
        <Section id="svc-quoteform" title={t.s12_quote_form_title} testId="svc-quote-section">
          <QuoteForm t={t} lang={lang} orderId={order.id} tpl={{
            phases: (Array.isArray(b.type.phases) ? (b.type.phases as { th: string; en: string; weight: number }[]) : []).map((p) => ({ title: lang === "en" ? p.en : p.th, weight: p.weight })),
            deposit: b.type.deposit_pct, progress: b.type.progress_pct, handover: b.type.handover_pct, retention: b.type.retention_pct,
          }} />
        </Section>
      )}

      {/* ───── ใบเสนอราคา ───── */}
      {(quote || acceptedQuote) && (() => {
        const q = quote ?? acceptedQuote!;
        const contractPreview = viewer === "customer" && quote && b.type && prov
          ? buildContractBody(t, { orderTitle: order.title, typeName: typeName(b.type, ui), address: order.address, items: q.items, total: Number(q.subtotal), split: { deposit: Number(q.deposit_pct), progress: Number(q.progress_pct), handover: Number(q.handover_pct), retention: Number(q.retention_pct) }, startDate: q.proposed_start, endDate: q.proposed_start, durationDays: q.duration_days, warrantyDays: b.type.warranty_days, phases: q.phases, baht: (n) => baht(n, lang), note: q.note })
          : "";
        return (
          <Section id="svc-quote" title={`${t.s12_quote_title} · v${q.version}`} testId="svc-quote-view">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.s12_quote_title}>
              <table className="w-full min-w-[420px] text-sm" data-testid="svc-quote-table">
                <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-1.5 pr-2 font-medium">{t.s12_q_desc}</th><th className="py-1.5 pr-2 text-right font-medium">{t.s12_q_qty}</th><th className="py-1.5 pr-2 text-right font-medium">{t.s12_q_price}</th><th className="py-1.5 text-right font-medium">{t.s12_q_total}</th></tr></thead>
                <tbody>{q.items.map((i, k) => <tr key={k} className="border-b border-line"><td className="py-1.5 pr-2">{i.desc}</td><td className="py-1.5 pr-2 text-right">{i.qty}{i.unit ? ` ${i.unit}` : ""}</td><td className="py-1.5 pr-2 text-right">{baht(i.unitPrice, lang)}</td><td className="py-1.5 text-right">{baht(i.qty * i.unitPrice, lang)}</td></tr>)}</tbody>
                <tfoot><tr><td colSpan={3} className="py-2 pr-2 text-right font-semibold">{t.s12_q_total}</td><td className="py-2 text-right text-lg font-semibold" data-testid="svc-quote-subtotal">{baht(Number(q.subtotal), lang)}</td></tr></tfoot>
              </table>
            </div>
            <p className="mt-2 text-sm text-muted">{fmt(t.s12_q_summary, { days: q.duration_days, start: day(q.proposed_start, lang) })} · {[["deposit", q.deposit_pct], ["progress", q.progress_pct], ["handover", q.handover_pct], ["retention", q.retention_pct]].filter(([, p]) => Number(p) > 0).map(([k, p]) => `${T(t, `s12_ms_${k}`)} ${p}%`).join(" · ")}</p>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs">{q.phases.map((p, i) => <li key={i} className="rounded-full bg-surface-2 px-3 py-1">{p.title} · {p.weight}% · {p.days} {t.s12_days}</li>)}</ul>
            {q.note && <p className="mt-2 text-sm">{q.note}</p>}
            {viewer === "customer" && quote && order.status === "quoted" && <div className="mt-4"><QuoteDecision t={t} orderId={order.id} quoteId={quote.id} contractPreview={contractPreview} /></div>}
          </Section>
        );
      })()}

      {/* ───── งวดเงิน ───── */}
      {b.milestones.length > 0 && (
        <Section id="svc-ms" title={t.s12_ms_title} testId="svc-milestones">
          <div className="flex h-7 w-full overflow-hidden rounded-full text-[11px] font-bold" aria-hidden>
            {b.milestones.filter((m) => Number(m.amount_thb) > 0).map((m) => <div key={m.id} className={`flex items-center justify-center truncate px-1 ${m.status === "paid" ? "bg-primary text-on-primary" : m.status === "due" ? "bg-gold text-navy-deep" : m.status === "cancelled" ? "bg-line text-muted line-through" : "bg-surface-2 text-muted"}`} style={{ width: `${(Number(m.amount_thb) / Math.max(1, total)) * 100}%` }}>{m.pct ? `${m.pct}%` : ""}</div>)}
          </div>
          <ul className="mt-3 divide-y divide-line">
            {b.milestones.map((m) => {
              const pay = m.payment_id ? b.payments[m.payment_id] : null;
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm" data-testid="svc-ms-row" data-kind={m.kind} data-status={m.status}>
                  <span className="min-w-0 flex-1"><b>{T(t, `s12_ms_${m.kind}`)}</b>{m.pct ? ` ${m.pct}%` : ""}{m.kind === "retention" && <span className="block text-xs text-muted">{t.s12_ms_retention_hint}</span>}</span>
                  <span className="tabular-nums">{baht(Number(m.amount_thb), lang)}</span>
                  {pill(m.status === "paid" ? "bg-primary-soft text-primary" : m.status === "due" ? "bg-gold-light/60 text-navy" : "bg-surface-2 text-muted", m.status === "due" && pay ? T(t, `pay_st_${pay.status}`) : T(t, `s12_msst_${m.status}`))}
                  {viewer === "customer" && m.status === "due" && m.payment_id && pay && ["awaiting_payment", "rejected"].includes(pay.status) && <Link href={`/pay/${m.payment_id}`} className="btn btn-primary min-h-10" data-testid="svc-pay-link">{t.s12_pay_now}</Link>}
                  {viewer === "customer" && m.status === "due" && m.payment_id && pay?.status === "awaiting_review" && <Link href={`/pay/${m.payment_id}`} className="text-xs underline">{t.s12_view_payment}</Link>}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">{t.s12_ms_note}</p>
        </Section>
      )}

      {/* ───── ความคืบหน้า + รายงานรายวัน ───── */}
      {(b.series.length > 1 || b.logs.length > 0 || canLog(order.status)) && (
        <Section id="svc-progress" title={t.s12_progress_title} testId="svc-progress">
          <ProgressChart t={t} series={b.series} today={b.today} />
          {b.phases.length > 0 && (
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2" data-testid="svc-phases">
              {b.phases.map((p) => <li key={p.id} className="flex items-center gap-2 text-sm" data-status={p.status}><span className={`grid size-5 place-items-center rounded-full text-[11px] ${p.status === "done" ? "bg-primary text-on-primary" : p.status === "doing" ? "bg-gold text-navy-deep" : "bg-line text-muted"}`}>{p.status === "done" ? "✓" : p.seq}</span><span className="flex-1">{p.title}</span><span className="text-xs text-muted">{p.weight}% · {day(p.planned_start, lang)}</span></li>)}
            </ul>
          )}
          {viewer === "provider" && canLog(order.status) && (
            <div className="mt-5 rounded-2xl border border-line p-3 md:p-4" data-testid="svc-log-section">
              <h3 className="font-semibold">{fmt(t.s12_log_today, { date: day(b.today, lang) })}</h3>
              <div className="mt-3">
                <LogForm key={`${b.today}:${b.logs.find((l) => l.log_date === b.today)?.updated_at ?? "new"}`} t={t} orderId={order.id} today={b.today} phases={b.phases.map((p) => ({ id: p.id, title: p.title, weight: p.weight, status: p.status }))} progress={order.progress} minPhotos={order.min_photos ?? 0}
                  pending={b.looseLogPhotos.map((m) => ({ id: m.id, url: m.url }))} attached={b.logs.find((l) => l.log_date === b.today)?.photos.length ?? 0} existing={b.logs.find((l) => l.log_date === b.today) ?? null} />
              </div>
            </div>
          )}
          <ol className="mt-5 space-y-4" data-testid="svc-log-feed">
            {b.logs.map((l) => (
              <li key={l.id} className="rounded-2xl border border-line p-3 md:p-4" data-testid="svc-log" data-date={l.log_date} data-progress={l.progress_pct}>
                <div className="flex flex-wrap items-center justify-between gap-2"><b>{day(l.log_date, lang)}</b><span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">{l.progress_pct}%</span></div>
                <p className="mt-2 whitespace-pre-line text-sm">{l.summary}</p>
                {l.tasks.length > 0 && <ul className="mt-2 text-sm">{l.tasks.map((x, i) => <li key={i}>{x.done ? "✔" : "◌"} {x.t}</li>)}</ul>}
                {l.delay_reason && <p className="mt-2 text-sm text-warning">⚠ {T(t, `s12_delay_${l.delay_reason}`)}{l.delay_days ? ` · +${l.delay_days} ${t.s12_days}` : ""}</p>}
                {l.issues && <p className="mt-1 text-sm text-muted">{l.issues}</p>}
                <Photos items={l.photos} label={t.s12_log_photos_label} />
                {b.comments.filter((c) => c.log_id === l.id).map((c) => <CommentBubble key={c.id} t={t} lang={lang} c={c} userId={userId} />)}
                {!final && <details className="mt-2"><summary className="min-h-11 cursor-pointer py-2 text-sm text-primary">{t.s12_comment_log_open}</summary><CommentForm t={t} orderId={order.id} logId={l.id} hideContacts={hide} compact /></details>}
              </li>
            ))}
            {b.logs.length === 0 && <li className="text-sm text-muted" data-testid="svc-no-logs">{t.s12_no_logs}</li>}
          </ol>
        </Section>
      )}

      {/* ───── งานเพิ่ม-ลด ───── */}
      {(b.changes.length > 0 || (viewer === "provider" && !visit && ["in_progress", "rework", "paused"].includes(order.status))) && (
        <Section id="svc-changes" title={t.s12_changes_title} testId="svc-changes">
          <ul className="space-y-3">
            {b.changes.map((c) => (
              <li key={c.id} className="rounded-xl border border-line p-3 text-sm" data-testid="svc-change" data-status={c.status}>
                <div className="flex flex-wrap items-center justify-between gap-2"><b>{c.title}</b>{pill(c.status === "approved" ? "bg-primary-soft text-primary" : c.status === "proposed" ? "bg-gold-light/60 text-navy" : "bg-surface-2 text-muted", T(t, `s12_chgst_${c.status}`))}</div>
                {c.detail && <p className="mt-1 text-muted">{c.detail}</p>}
                <p className="mt-1">{Number(c.amount_thb) !== 0 && <b>{Number(c.amount_thb) > 0 ? "+" : ""}{baht(Number(c.amount_thb), lang)}</b>}{Number(c.amount_thb) !== 0 && c.days_delta !== 0 ? " · " : ""}{c.days_delta !== 0 && <b>{c.days_delta > 0 ? "+" : ""}{c.days_delta} {t.s12_days}</b>}</p>
                {viewer === "customer" && c.status === "proposed" && <ChangeDecision t={t} changeId={c.id} />}
                {viewer === "provider" && c.status === "proposed" && <div className="mt-2"><CancelChange t={t} changeId={c.id} /></div>}
              </li>
            ))}
          </ul>
          {viewer === "provider" && !visit && ["in_progress", "rework", "paused"].includes(order.status) && <details className="mt-4 rounded-xl border border-line p-3"><summary className="min-h-11 cursor-pointer py-2 font-medium" data-testid="svc-chg-open">{t.s12_chg_open}</summary><div className="mt-3"><ChangeForm t={t} orderId={order.id} /></div></details>}
        </Section>
      )}

      {/* ───── ส่งงาน / ตรวจรับ / งานแก้ ───── */}
      {viewer === "provider" && order.status === "in_progress" && withReport && (
        <Section id="svc-findings" title={t.s12_fnd_title_sec} testId="svc-findings-section">
          <p className="mb-3 text-sm text-muted">{t.s12_fnd_hint}</p>
          <ul className="mb-4 space-y-3">
            {b.findings.map((f) => <li key={f.id} className="rounded-xl border border-line p-3 text-sm" data-testid="svc-finding" data-severity={f.severity}><div className="flex flex-wrap items-center justify-between gap-2"><b>{f.title}</b><span className="text-xs font-semibold">{T(t, `s12_sev_${f.severity}`)} · {secLabel(f.section)}</span></div>{f.detail && <p className="mt-1 text-muted">{f.detail}</p>}<FindingTools t={t} orderId={order.id} findingId={f.id} photos={(b.photosByRef.get(f.id) ?? []).map((m) => ({ id: m.id, url: m.url }))} /></li>)}
            {b.findings.length === 0 && <li className="text-sm text-muted">{t.s12_fnd_none}</li>}
          </ul>
          <FindingForm t={t} orderId={order.id} sections={tplRows.map((r) => ({ value: r.th, label: ui === "th" ? r.th : r.en }))} />
        </Section>
      )}
      {withFiles && ((viewer === "provider" && order.status === "in_progress") || b.deliverables.length > 0) && (
        <Section id="svc-deliverables" title={t.s12_dlv_title} testId="svc-deliverables-section">
          <ul className="space-y-2" data-testid="svc-deliverables">
            {b.deliverables.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3 text-sm" data-testid="svc-deliverable" data-kind={d.kind}>
                {d.kind === "file" && d.mime?.startsWith("image/") ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.url ?? ""} alt={d.label ?? ""} loading="lazy" className="size-16 rounded-lg border border-line object-cover" /> : <span className="grid size-10 place-items-center rounded-lg bg-surface-2" aria-hidden>{d.kind === "link" ? "🔗" : "📄"}</span>}
                <span className="min-w-0 flex-1"><a href={d.url ?? "#"} target="_blank" rel="noreferrer noopener" className="font-medium text-primary underline">{d.label || (d.kind === "link" ? t.s12_dlv_link : t.s12_dlv_file)}</a>{d.size != null && <span className="ml-2 text-xs text-muted">{(d.size / 1048576).toFixed(1)} MB</span>}</span>
                {viewer === "provider" && order.status === "in_progress" && <DeliverableDelete t={t} id={d.id} />}
              </li>
            ))}
            {b.deliverables.length === 0 && <li className="text-sm text-muted">{t.s12_dlv_none}</li>}
          </ul>
          {viewer === "provider" && order.status === "in_progress" && <div className="mt-4"><DeliverablesPanel t={t} orderId={order.id} /></div>}
        </Section>
      )}
      {viewer === "provider" && order.status === "in_progress" && (
        <Section id="svc-ready" title={visit ? t.s12_visit_deliver_title : t.s12_ready_title} testId="svc-ready-section">
          {visit
            ? <DeliverVisit t={t} orderId={order.id} ready={order.progress >= 100 && b.phases.length > 0 && b.phases.every((p) => p.status === "done")} needsReport={summaryNeeded} missing={withReport ? reportCoverage(tplRows.map((r) => r.th), b.findings).map(secLabel) : []} fileCount={withFiles ? b.deliverables.length : null} />
            : <ReadyButton t={t} orderId={order.id} ready={order.progress >= 100 && b.phases.length > 0 && b.phases.every((p) => p.status === "done")} />}
        </Section>
      )}
      {(withReport || withFiles) && b.report && (
        <Section id="svc-report" title={t.s12_rep_title} testId="svc-report-section" tone="gold">
          {b.report.score != null
            ? <ReportDashboard t={t} lang={lang} findings={b.findings} report={{ ...b.report, score: b.report.score }} photos={b.photosByRef} sectionLabel={secLabel} repairHref={viewer === "customer" ? repairHref : null} recheck={!!b.type?.recheck} printHref={`/my-services/${order.id}/print`} />
            : <p className="whitespace-pre-line text-sm" data-testid="rep-summary">{b.report.summary}</p>}
        </Section>
      )}
      {!!b.type?.recheck && order.status === "warranty" && viewer === "customer" && (
        <Section id="svc-recheck" title={t.s12_rc_title} testId="svc-recheck-section"><RequestRecheck t={t} orderId={order.id} /></Section>
      )}
      {!!b.type?.recheck && order.status === "warranty" && viewer === "provider" && (
        <Section id="svc-recheck" title={t.s12_rc_title} testId="svc-recheck-section">
          <p className="mb-3 text-sm text-muted">{t.s12_rc_provider_hint}</p>
          <ul className="space-y-3">{b.findings.filter((f) => f.severity !== "ok").map((f) => <RecheckRow key={f.id} t={t} orderId={order.id} f={f} photos={(b.photosByRef.get(f.id) ?? []).filter((m) => m.stage === "after").map((m) => ({ id: m.id, url: m.url }))} />)}</ul>
        </Section>
      )}
      {visit && viewer === "customer" && order.status === "ready_for_inspection" && (
        <Section id="svc-receive" title={t.s12_visit_receive_title} testId="svc-receive-section" tone="gold"><ConfirmDelivery t={t} orderId={order.id} /></Section>
      )}
      {visit && viewer === "provider" && order.status === "ready_for_inspection" && <p className="rounded-2xl border border-line p-3 text-sm text-muted" data-testid="svc-visit-waiting">{t.s12_waiting_customer}</p>}
      {b.inspection && ["ready_for_inspection", "rework", "accepted", "awaiting_retention", "warranty", "closed", "disputed"].includes(order.status) && (
        <Section id="svc-inspect" title={`${t.s12_inspect_title} · ${fmt(t.s12_round, { n: b.inspection.round })}`} testId="svc-inspect-section">
          {viewer === "customer" && order.status === "ready_for_inspection" && b.inspection.status === "open" ? (
            <InspectionChecklist t={t} orderId={order.id} inspectionId={b.inspection.id} round={b.inspection.round} items={b.inspectionItems} photos={Object.fromEntries(b.inspectionItems.map((i) => [i.id, (b.photosByRef.get(i.id) ?? []).map((m) => ({ id: m.id, url: m.url }))]))} />
          ) : (
            <ul className="divide-y divide-line" data-testid="svc-insp-readonly">
              {b.inspectionItems.map((i) => <li key={i.id} className="py-2 text-sm" data-status={i.status}><span className={i.status === "pass" ? "text-success" : i.status === "fail" ? "text-danger" : i.status === "waived" ? "text-warning" : "text-muted"}>{i.status === "pass" ? "✓" : i.status === "fail" ? "✗" : i.status === "waived" ? "≈" : "◌"}</span> {i.title}{i.note && <span className="block pl-5 text-xs text-muted">{i.note}</span>}<Photos items={b.photosByRef.get(i.id) ?? []} /></li>)}
            </ul>
          )}
          {viewer === "customer" && order.status === "ready_for_inspection" && b.inspection.status === "passed" && <div className="mt-4"><SignOff t={t} orderId={order.id} /></div>}
          {viewer === "provider" && order.status === "ready_for_inspection" && <p className="mt-3 text-sm text-muted">{t.s12_waiting_customer}</p>}
        </Section>
      )}
      {b.defects.length > 0 && (
        <Section id="svc-defects" title={t.s12_defects_title} testId="svc-defects">
          <ul className="space-y-3">
            {b.defects.map((d) => (
              <li key={d.id} className="rounded-xl border border-line p-3 text-sm" data-testid="svc-defect" data-status={d.status}>
                <div className="flex flex-wrap items-center justify-between gap-2"><b>{d.title}</b>{pill(d.status === "verified" ? "bg-primary-soft text-primary" : d.status === "fixed" ? "bg-gold-light/60 text-navy" : "border border-danger bg-surface text-danger", T(t, `s12_dfst_${d.status}`))}</div>
                {d.detail && <p className="mt-1 text-muted">{d.detail}</p>}
                {d.due_on && d.status === "open" && <p className="mt-1 text-xs">{t.s12_due}: {day(d.due_on, lang)}</p>}
                {d.fixed_note && <p className="mt-1">🔧 {d.fixed_note}</p>}
                <Photos items={[...(d.item_id ? b.photosByRef.get(d.item_id) ?? [] : []), ...(b.photosByRef.get(d.id) ?? [])]} />
                {viewer === "provider" && order.status === "rework" && d.status === "open" && <DefectFix t={t} orderId={order.id} defectId={d.id} photos={[]} />}
              </li>
            ))}
          </ul>
          {viewer === "provider" && order.status === "rework" && <div className="mt-4"><ResubmitButton t={t} orderId={order.id} ok={b.defects.some((d) => d.status === "fixed") && !b.defects.some((d) => d.status === "open")} /></div>}
        </Section>
      )}

      {/* ───── ประกัน · รีวิว ───── */}
      {["warranty", "closed"].includes(order.status) && (!visit || !!order.warranty_until) && (
        <Section id="svc-warranty" title={t.s12_warranty_title} testId="svc-warranty">
          <p className="text-sm">{t.s12_f_warranty_until}: <b>{day(order.warranty_until, lang)}</b></p>
          <ul className="mt-3 space-y-3">
            {b.claims.map((c) => <li key={c.id} className="rounded-xl border border-line p-3 text-sm" data-testid="svc-claim" data-status={c.status}><div className="flex flex-wrap justify-between gap-2"><b>{c.title}</b>{pill("bg-surface-2", T(t, `s12_clst_${c.status}`))}</div>{c.detail && <p className="mt-1 text-muted">{c.detail}</p>}{c.resolution && <p className="mt-1">✔ {c.resolution}</p>}{viewer !== "customer" && ["open", "in_progress"].includes(c.status) && <ClaimResolve t={t} claimId={c.id} />}</li>)}
          </ul>
          {viewer === "customer" && order.status === "warranty" && <div className="mt-4"><h3 className="font-semibold">{t.s12_claim_new}</h3><div className="mt-2"><WarrantyForm t={t} orderId={order.id} /></div></div>}
        </Section>
      )}
      {["accepted", "awaiting_retention", "warranty", "closed"].includes(order.status) && (
        <Section id="svc-review" title={t.s12_review_title} testId="svc-review">
          {b.review ? (
            <div data-testid="svc-review-done"><p className="text-lg" aria-label={`${b.review.rating}/5`}>{"★".repeat(b.review.rating)}{"☆".repeat(5 - b.review.rating)}</p>{b.review.comment && <p className="mt-1 text-sm">{b.review.comment}</p>}</div>
          ) : viewer === "customer" ? <ReviewForm t={t} orderId={order.id} /> : <p className="text-sm text-muted">{t.s12_review_none}</p>}
        </Section>
      )}

      {/* ───── ข้อพิพาท ───── */}
      {b.disputes.length > 0 && (
        <Section id="svc-disputes" title={t.s12_disputes_title} testId="svc-disputes" tone="gold">
          <ul className="space-y-2 text-sm">{b.disputes.map((d) => <li key={d.id} className="rounded-xl border border-line p-3" data-status={d.status}><p>{d.reason}</p>{d.resolution && <p className="mt-1">✔ {d.resolution}</p>}<p className="mt-1 text-xs text-muted">{dt(d.created_at, lang)} · {T(t, `s12_dispst_${d.status}`)}</p></li>)}</ul>
        </Section>
      )}

      {/* ───── แชต/คำถาม ───── */}
      <Section id="svc-thread" title={t.s12_thread_title} testId="svc-thread">
        <ol className="space-y-2" data-testid="svc-thread-list">
          {b.comments.filter((c) => !c.log_id).map((c) => <CommentBubble key={c.id} t={t} lang={lang} c={c} userId={userId} />)}
          {b.comments.filter((c) => !c.log_id).length === 0 && <li className="text-sm text-muted">{t.s12_thread_empty}</li>}
        </ol>
        {!final && <CommentForm t={t} orderId={order.id} hideContacts={hide && viewer !== "staff"} />}
      </Section>

      {/* ───── สัญญา ───── */}
      {order.signed_at && order.contract_body && (
        <Section id="svc-contract" title={t.s12_contract_title} testId="svc-contract">
          <details><summary className="min-h-11 cursor-pointer py-2 font-medium">{t.s12_contract_read}</summary><pre className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{order.contract_body}</pre></details>
          <p className="mt-2 text-xs text-muted">{fmt(t.s12_contract_signed, { name: order.signed_name ?? "", at: dt(order.signed_at, lang) })}</p>
          <p className="break-all font-mono text-[11px] text-muted" data-testid="svc-contract-sha">SHA-256 {order.contract_sha256}</p>
          {order.accepted_at && <p className="mt-2 text-sm">{fmt(t.s12_handover_signed, { name: order.accepted_name ?? "", at: dt(order.accepted_at, lang) })}{order.accept_remarks ? ` — ${order.accept_remarks}` : ""}</p>}
        </Section>
      )}

      {/* ───── ยกเลิก/ข้อพิพาท ───── */}
      {!final && (
        <div className="flex flex-wrap items-start gap-4">
          {viewer === "customer" && cancellable && <CancelOrder t={t} orderId={order.id} />}
          {viewer !== "staff" && ["in_progress", "ready_for_inspection", "rework", "warranty"].includes(order.status) && <DisputeForm t={t} orderId={order.id} />}
        </div>
      )}
      <span hidden data-path={provPath} />
    </div>
  );
}

function Fact({ k, v, testId }: { k: string; v: string; testId?: string }) {
  return <div><dt className="text-xs text-muted">{k}</dt><dd className="font-medium" data-testid={testId}>{v}</dd></div>;
}

function CommentBubble({ t, lang, c, userId }: { t: Dict; lang: "th" | "en"; c: Bundle["comments"][number]; userId: string }) {
  const mine = c.author_id === userId;
  return (
    <li className={`rounded-2xl p-3 text-sm ${mine ? "ml-6 bg-primary-soft" : "mr-6 bg-surface-2"}`} data-testid="svc-comment" data-role={c.author_role}>
      <p className="text-xs text-muted">{T(t, `s12_role_${c.author_role}`)} · {dt(c.created_at, lang)}</p>
      <p className="mt-1 whitespace-pre-line">{c.body}</p>
      {c.masked && <p className="mt-1 text-xs text-warning">{t.s12_masked_flag}</p>}
    </li>
  );
}
