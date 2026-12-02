"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/i18n/dict";
import { fmt as tpl } from "@/lib/i18n/dict";
import { affordability, monthlyPayment, mortgage, splitAt, upfrontCosts, yearlySchedule, type Rates } from "@/lib/calc/finance";

const num = (s: string) => {
  const n = Number(String(s).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function Field({ label, value, onChange, testId, onFocus, onBlur }: { label: string; value: string; onChange: (v: string) => void; testId: string; onFocus?: () => void; onBlur?: () => void }) {
  return (
    <label className="block text-sm font-medium">{label}
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onBlur={onBlur} className="field mt-1" data-testid={testId} />
    </label>
  );
}

/** แถบสองสี (เช่น เงินต้น/ดอกเบี้ย) — ตัวเลขอยู่ในตัวหนังสือด้านล่างด้วย ไม่พึ่งสีอย่างเดียว */
function SplitBar({ aPct, aLabel, bLabel, testId }: { aPct: number; aLabel: string; bLabel: string; testId: string }) {
  const a = Math.min(100, Math.max(0, aPct));
  return (
    <div className="flex h-7 w-full overflow-hidden rounded-full text-xs font-bold" data-testid={testId} aria-hidden>
      <div className="flex items-center justify-center bg-gold text-navy-deep transition-[width] duration-300" style={{ width: `${a}%` }}>{a >= 12 ? aLabel : ""}</div>
      <div className="flex items-center justify-center bg-primary text-on-primary transition-[width] duration-300" style={{ width: `${100 - a}%` }}>{100 - a >= 12 ? bLabel : ""}</div>
    </div>
  );
}

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => <li key={i.label} className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: i.color }} />{i.label}</li>)}
    </ul>
  );
}

const GOLD = "var(--c-gold)";
const EMERALD = "var(--c-primary)";
const NAVY_LINE = "var(--c-ink)";

/** กราฟเส้นเบาๆ (SVG) — ใช้กับยอดคงเหลือรายปี และเงินต้น/ดอกเบี้ยสะสม */
function LineChart({ series, ymax, label, area }: { series: { values: number[]; color: string }[]; ymax: number; label: string; area?: boolean }) {
  const W = 320, H = 150, L = 34, B = 18, T = 6, R = 6;
  const n = Math.max(2, series[0]?.values.length ?? 2);
  const x = (i: number) => L + ((W - L - R) * i) / (n - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (ymax > 0 ? v / ymax : 0));
  const xStep = n - 1 > 20 ? 5 : n - 1 > 10 ? 2 : 1;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const lab = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${Math.round(v / 1000)}k`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      {ticks.map((k) => <g key={k}><line x1={L} x2={W - R} y1={y(ymax * k)} y2={y(ymax * k)} stroke="var(--c-line)" /><text x={L - 4} y={y(ymax * k) + 3} textAnchor="end" fontSize="8" fill="var(--c-muted)">{lab(ymax * k)}</text></g>)}
      {Array.from({ length: Math.floor((n - 1) / xStep) + 1 }, (_, k) => k * xStep).map((yr) => <text key={yr} x={x(yr)} y={H - 4} textAnchor="middle" fontSize="8" fill="var(--c-muted)">{yr}</text>)}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
        return (
          <g key={si}>
            {area && <polygon points={`${L},${y(0)} ${pts} ${x(n - 1)},${y(0)}`} fill={s.color} opacity="0.14" />}
            <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}

function Gauge({ pct, zone, label }: { pct: number; zone: "good" | "caution" | "high"; label: string }) {
  // ครึ่งวงกลม: 0–60% ของรายได้ → 0–180° (เขียว ≤30 · เหลือง 30–40 · แดง >40)
  const W = 200, cx = 100, cy = 100, r = 80;
  const pt = (f: number) => [cx + r * Math.cos(Math.PI * (1 - f)), cy - r * Math.sin(Math.PI * (1 - f))] as const;
  const arc = (a: number, b: number, color: string) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return <path key={color} d={`M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`} stroke={color} strokeWidth="14" fill="none" />; };
  const [nx, ny] = pt(Math.min(1, pct / 60));
  const color = zone === "good" ? "var(--c-success)" : zone === "caution" ? "var(--c-warning)" : "var(--c-danger)";
  return (
    <svg viewBox={`0 0 ${W} 124`} role="img" aria-label={label} className="mx-auto h-auto w-full max-w-[220px]">
      {arc(0, 0.5, "var(--c-success)")}{arc(0.5, 0.667, "var(--c-warning)")}{arc(0.667, 1, "var(--c-danger)")}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--c-ink)" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" fill="var(--c-ink)" />
      <text x={cx} y={cy + 22} textAnchor="middle" fontSize="20" fontWeight="700" fill={color}>{Math.round(pct)}%</text>
    </svg>
  );
}

export type MortgagePanelProps = {
  t: Dict; lang: "th" | "en"; rates: Rates;
  price: string; setPrice: (v: string) => void; down: string; setDown: (v: string) => void;
  rate: string; setRate: (v: string) => void; years: string; setYears: (v: string) => void;
  onReset: () => void;
  compact?: boolean; fullHref?: string; lockPrice?: boolean;
};

export function MortgagePanel(p: MortgagePanelProps) {
  const { t, lang, rates } = p;
  const f = (n: number, d = 0) => n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: d });
  const baht = (n: number) => `฿${f(n)}`;

  const price = Math.max(0, num(p.price));
  const downPct = Math.min(100, Math.max(0, num(p.down)));
  const annual = Math.max(0, num(p.rate));
  const years = Math.min(60, Math.max(0, num(p.years)));
  const n = Math.round(years * 12);

  const m = useMemo(() => mortgage({ price, downPct, annualPct: annual, years }), [price, downPct, annual, years]);

  // วงเงินกู้ที่แก้ได้ตรงๆ — แก้แล้วคำนวณ %ดาวน์กลับ (สองทางเชื่อมกัน)
  const [loanEdit, setLoanEdit] = useState<string | null>(null);
  const loanShown = loanEdit ?? String(Math.round(m.loan));
  const onLoan = (v: string) => {
    setLoanEdit(v);
    const l = num(v);
    if (price > 0) p.setDown(String(Math.round((1 - Math.min(l, price) / price) * 10000) / 100));
  };

  const [monthRaw, setMonthRaw] = useState(1);
  const month = Math.min(Math.max(1, monthRaw), Math.max(1, n));
  const split = useMemo(() => splitAt(m.loan, annual, years, month), [m.loan, annual, years, month]);
  const up = useMemo(() => upfrontCosts({ price, loan: m.loan, rates }), [price, m.loan, rates]);
  const sched = useMemo(() => yearlySchedule(m.loan, annual, years), [m.loan, annual, years]);

  const rateOpts = useMemo(() => [...new Set([3, 4, 5, 6, annual].map((r) => Math.round(r * 100) / 100))].sort((a, b) => a - b).slice(0, 6), [annual]);
  const yearOpts = useMemo(() => [...new Set([20, 25, 30, 35, Math.round(years)].filter((y) => y > 0))].sort((a, b) => a - b).slice(0, 6), [years]);

  const [income, setIncome] = useState("");
  const aff = affordability(m.monthly, num(income));
  const ltv = price > 0 ? Math.round((m.loan / price) * 100) : 0;
  const hasLoan = m.loan > 0 && n > 0;
  const reset = () => { setLoanEdit(null); setMonthRaw(1); setIncome(""); p.onReset(); };

  return (
    <div data-testid="mortgage-panel">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.calc_price} value={p.price} onChange={p.setPrice} testId="calc-price" />
        <Field label={t.m12_loan_amount} value={loanShown} onChange={onLoan} testId="calc-loanamt" onFocus={() => setLoanEdit(String(Math.round(m.loan)))} onBlur={() => setLoanEdit(null)} />
        <Field label={t.calc_down_pct} value={p.down} onChange={(v) => { setLoanEdit(null); p.setDown(v); }} testId="calc-down" />
        <Field label={t.calc_rate} value={p.rate} onChange={p.setRate} testId="calc-rate" />
        <Field label={t.calc_years} value={p.years} onChange={p.setYears} testId="calc-years" />
        <div className="flex items-end"><button type="button" data-nobusy="true" onClick={reset} className="min-h-11 w-full rounded-full border-2 border-ink px-4 font-semibold text-ink hover:bg-surface-2" data-testid="mort-reset">{t.m12_recalc}</button></div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2" aria-live="polite" data-testid="calc-output">
        {/* ค่างวด + สัดส่วนเงินต้น/ดอกเบี้ยของงวดที่เลือก */}
        <section className="rounded-2xl border border-line p-4" aria-labelledby="m12-split-h">
          <h3 id="m12-split-h" className="text-sm text-muted">{t.m12_monthly}</h3>
          <p className="mt-1 font-display text-3xl font-bold" data-testid="out-monthly">{baht(m.monthly)}<span className="ml-1 text-sm font-medium text-muted">{t.m12_per_month}</span></p>
          {hasLoan ? (
            <>
              <div className="mt-4"><SplitBar aPct={split.principalPct} aLabel={`${Math.round(split.principalPct)}%`} bLabel={`${Math.round(split.interestPct)}%`} testId="mort-split-bar" /></div>
              <Legend items={[{ color: GOLD, label: `${t.m12_principal} ${baht(split.principal)}` }, { color: EMERALD, label: `${t.m12_interest} ${baht(split.interest)}` }]} />
              <p className="mt-2 text-xs text-muted" data-testid="mort-split-text">{tpl(t.m12_month_n, { n: month })} · {t.m12_principal} {Math.round(split.principalPct)}% / {t.m12_interest} {Math.round(split.interestPct)}% · {t.m12_balance_after}: {baht(split.balance)}</p>
              <label className="mt-3 block text-xs font-medium text-muted">{t.m12_pick_month}: {month}
                <input type="range" min={1} max={Math.max(1, n)} value={month} onChange={(e) => setMonthRaw(Number(e.target.value))} className="mt-1 w-full accent-[var(--color-primary)]" data-testid="mort-slider" />
              </label>
            </>
          ) : null}
        </section>

        {/* เงินก้อนแรก */}
        <section className="rounded-2xl border border-line p-4" aria-labelledby="m12-up-h">
          <h3 id="m12-up-h" className="text-sm text-muted">{t.m12_upfront}</h3>
          <p className="mt-1 font-display text-3xl font-bold" data-testid="out-upfront">{baht(up.total)}</p>
          <div className="mt-4"><SplitBar aPct={price > 0 ? 100 - ltv : 0} aLabel={`${100 - ltv}%`} bLabel={`${ltv}%`} testId="mort-down-bar" /></div>
          <Legend items={[{ color: GOLD, label: `${t.m12_down} ${baht(up.down)}` }, { color: EMERALD, label: tpl(t.m12_loan_ltv, { n: ltv }) + ` ${baht(m.loan)}` }]} />
          <dl className="mt-3 space-y-1 text-xs text-muted">
            <div className="flex justify-between gap-3"><dt>{t.m12_mfee}</dt><dd className="font-medium text-ink" data-testid="out-mfee">{baht(up.mortgageFee)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{t.m12_tfee}</dt><dd className="font-medium text-ink" data-testid="out-tfee">{baht(up.buyerTransfer)}</dd></div>
          </dl>
        </section>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[[t.calc_loan, baht(m.loan), "out-loan"], [t.calc_down, baht(m.down), "out-down"], [t.calc_total_interest, baht(m.totalInterest), "out-interest"], [t.calc_total_paid, baht(m.totalPaid), "out-total-paid"]].map(([l, v, id]) => (
          <div key={id} className="rounded-2xl border border-line p-3"><dt className="text-xs text-muted">{l}</dt><dd className="mt-1 font-semibold" data-testid={id}>{v}</dd></div>
        ))}
      </dl>

      <details className="group mt-5 rounded-2xl border border-line" open={!p.compact} data-testid="mort-details">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-semibold">{t.m12_more}</summary>
        <div className="space-y-6 px-4 pb-4">
          {hasLoan && sched.length > 1 && (
            <div className="grid gap-5 md:grid-cols-2">
              <figure>
                <figcaption className="mb-1 text-sm font-semibold">{t.m12_chart_balance}</figcaption>
                <LineChart series={[{ values: sched.map((r) => r.balance), color: NAVY_LINE }]} ymax={m.loan} area label={tpl(t.m12_sr_balance, { start: f(m.loan), end: sched.length - 1 })} />
              </figure>
              <figure>
                <figcaption className="mb-1 text-sm font-semibold">{t.m12_chart_cum}</figcaption>
                <LineChart series={[{ values: sched.map((r) => r.cumPrincipal), color: GOLD }, { values: sched.map((r) => r.cumInterest), color: EMERALD }]} ymax={Math.max(m.loan, sched[sched.length - 1].cumInterest)} label={tpl(t.m12_sr_cum, { int: f(m.totalInterest), prin: f(m.loan) })} />
                <Legend items={[{ color: GOLD, label: t.m12_principal }, { color: EMERALD, label: t.m12_interest }]} />
              </figure>
            </div>
          )}

          {hasLoan && (
            <div className="grid gap-5 md:grid-cols-2">
              <CompareTable title={t.m12_cmp_rate} first={t.m12_col_rate} t={t} testId="mort-cmp-rate"
                rows={rateOpts.map((r) => ({ key: String(r), label: `${r}%`, monthly: monthlyPayment(m.loan, r, years), current: Math.abs(r - annual) < 1e-9, total: monthlyPayment(m.loan, r, years) * n - m.loan }))} baht={baht} />
              <CompareTable title={t.m12_cmp_years} first={t.m12_col_years} t={t} testId="mort-cmp-years"
                rows={yearOpts.map((y) => ({ key: String(y), label: tpl(t.m12_years_n, { n: y }), monthly: monthlyPayment(m.loan, annual, y), current: y === Math.round(years), total: monthlyPayment(m.loan, annual, y) * y * 12 - m.loan }))} baht={baht} />
            </div>
          )}

          <section aria-labelledby="m12-aff-h" className="rounded-2xl border border-dashed border-line p-4" data-testid="mort-afford">
            <h3 id="m12-aff-h" className="text-sm font-semibold">{t.m12_afford_title}</h3>
            <div className="mt-2 grid items-center gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">{t.m12_income}
                <input inputMode="numeric" value={income} onChange={(e) => setIncome(e.target.value)} className="field mt-1" data-testid="mort-income" />
              </label>
              <div aria-live="polite">
                {aff ? (
                  <>
                    <Gauge pct={aff.pct} zone={aff.zone} label={tpl(t.m12_afford_pct, { pct: Math.round(aff.pct) })} />
                    <p className="mt-1 text-center text-sm font-semibold" data-testid="mort-afford-text">{tpl(t.m12_afford_pct, { pct: Math.round(aff.pct) })} · {aff.zone === "good" ? t.m12_afford_good : aff.zone === "caution" ? t.m12_afford_caution : t.m12_afford_high}</p>
                    <p className="text-center text-xs text-muted">{tpl(t.m12_afford_need, { n: f(aff.incomeNeeded40) })}</p>
                  </>
                ) : null}
              </div>
            </div>
            <p className="mt-2 text-xs text-muted">{t.m12_afford_note}</p>
          </section>
        </div>
      </details>

      <p className="mt-4 text-xs text-muted">{t.m12_disclaimer}</p>
      {p.fullHref && <Link href={p.fullHref} data-track-tool="calc_mortgage" className="mt-3 inline-flex min-h-11 items-center rounded-full border-2 border-ink px-5 text-sm font-semibold text-ink hover:bg-surface-2" data-testid="mort-open-full">{t.m12_open_full}</Link>}
    </div>
  );
}

function CompareTable({ title, first, rows, baht, t, testId }: { title: string; first: string; rows: { key: string; label: string; monthly: number; total: number; current: boolean }[]; baht: (n: number) => string; t: Dict; testId: string }) {
  const max = Math.max(1, ...rows.map((r) => r.monthly));
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={title}>
        <table className="w-full min-w-[300px] text-sm" data-testid={testId}>
          <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-1.5 pr-2 font-medium">{first}</th><th className="py-1.5 pr-2 text-right font-medium">{t.m12_col_monthly}</th><th className="py-1.5 text-right font-medium">{t.m12_col_total_int}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={`border-b border-line ${r.current ? "bg-primary-soft font-semibold" : ""}`} aria-current={r.current ? "true" : undefined}>
                <td className="py-1.5 pr-2">{r.label}</td>
                <td className="py-1.5 pr-2 text-right"><span className="block">{baht(r.monthly)}</span><span aria-hidden className="mt-0.5 block h-1.5 rounded-full bg-primary/70" style={{ width: `${(r.monthly / max) * 100}%`, marginLeft: "auto" }} /></td>
                <td className="py-1.5 text-right">{baht(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
