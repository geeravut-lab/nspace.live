"use client";

import { useEffect, useMemo, useState } from "react";
import { trackTool } from "@/lib/usage/client";
import type { Dict } from "@/lib/i18n/dict";
import { mortgage, rentVsBuy, rentalYield, transferCosts, type Rates } from "@/lib/calc/finance";

type Tab = "mortgage" | "transfer" | "yield" | "rvb";
const num = (s: string) => {
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function Field({ label, value, onChange, testId, step }: { label: string; value: string; onChange: (v: string) => void; testId: string; step?: string }) {
  return (
    <label className="block text-sm font-medium">{label}
      <input inputMode="decimal" step={step} value={value} onChange={(e) => onChange(e.target.value)} className="field mt-1" data-testid={testId} />
    </label>
  );
}
function Out({ label, value, big, testId }: { label: string; value: string; big?: boolean; testId?: string }) {
  return (
    <div className="rounded-2xl border border-line p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={big ? "mt-1 font-display text-3xl font-bold" : "mt-1 font-semibold"} data-testid={testId}>{value}</dd>
    </div>
  );
}

export function Calculators({ t, lang, rates, initialPrice }: { t: Dict; lang: "th" | "en"; rates: Rates; initialPrice: number }) {
  const [tab, setTab] = useState<Tab>("mortgage");
  useEffect(() => { trackTool("calc_mortgage"); }, []); // เปิดเครื่องคำนวณ = ใช้แบบแรกเป็นค่าเริ่มต้น (แบบอื่นนับเมื่อกดแท็บ)
  const fmt = (n: number, d = 0) => n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: d });
  const baht = (n: number) => `฿${fmt(n)}`;

  // สินเชื่อ
  const [price, setPrice] = useState(String(initialPrice));
  const [down, setDown] = useState(String(100 - rates.default_ltv_pct));
  const [rate, setRate] = useState(String(rates.default_interest_pct));
  const [years, setYears] = useState("30");
  const m = useMemo(() => mortgage({ price: num(price), downPct: num(down), annualPct: num(rate), years: num(years) }), [price, down, rate, years]);

  // ค่าโอน/ภาษี
  const [appraised, setAppraised] = useState("");
  const [held, setHeld] = useState("3");
  const [household, setHousehold] = useState(false);
  const [loan, setLoan] = useState("");
  const tc = useMemo(() => transferCosts({ price: num(price), appraised: appraised ? num(appraised) : null, yearsHeld: num(held), loan: num(loan), rates, inHouseholdOver1y: household }), [price, appraised, held, loan, rates, household]);

  // ผลตอบแทนเช่า
  const [rent, setRent] = useState("15000");
  const [vac, setVac] = useState("8");
  const [costs, setCosts] = useState("20000");
  const [pcosts, setPcosts] = useState("100000");
  const y = useMemo(() => rentalYield({ price: num(price), monthlyRent: num(rent), vacancyPct: num(vac), annualCosts: num(costs), purchaseCosts: num(pcosts) }), [price, rent, vac, costs, pcosts]);

  // เช่า vs ซื้อ
  const [rg, setRg] = useState("3");
  const [ap, setAp] = useState("3");
  const [inv, setInv] = useState("3");
  const [mt, setMt] = useState("0.5");
  const [cl, setCl] = useState("3");
  const [hz, setHz] = useState("20");
  const rvb = useMemo(
    () => rentVsBuy({ price: num(price), downPct: num(down), annualPct: num(rate), loanYears: num(years) || 30, monthlyRent: num(rent), rentGrowthPct: num(rg), appreciationPct: num(ap), investReturnPct: num(inv), maintenancePct: num(mt), closingPct: num(cl), horizonYears: Math.max(1, Math.min(40, Math.trunc(num(hz)))) }),
    [price, down, rate, years, rent, rg, ap, inv, mt, cl, hz],
  );

  const tabs: [Tab, string][] = [["mortgage", t.calc_tab_mortgage], ["transfer", t.calc_tab_transfer], ["yield", t.calc_tab_yield], ["rvb", t.calc_tab_rvb]];
  return (
    <div data-testid="calculators">
      <div role="tablist" aria-label={t.calc_title} className="mb-5 flex gap-1 overflow-x-auto rounded-full bg-surface-2 p-1">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-nobusy="true" onClick={() => setTab(k)} data-track-tool={`calc_${k}`} data-testid={`calc-tab-${k}`}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium ${tab === k ? "bg-primary text-on-primary" : ""}`}>{label}</button>
        ))}
      </div>

      <section className="card p-5 md:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.calc_price} value={price} onChange={setPrice} testId="calc-price" />
          {(tab === "mortgage" || tab === "rvb") && <Field label={t.calc_down_pct} value={down} onChange={setDown} testId="calc-down" />}
          {(tab === "mortgage" || tab === "rvb") && <Field label={t.calc_rate} value={rate} onChange={setRate} testId="calc-rate" />}
          {(tab === "mortgage" || tab === "rvb") && <Field label={t.calc_years} value={years} onChange={setYears} testId="calc-years" />}
          {tab === "transfer" && <Field label={t.calc_appraised} value={appraised} onChange={setAppraised} testId="calc-appraised" />}
          {tab === "transfer" && <Field label={t.calc_years_held} value={held} onChange={setHeld} testId="calc-held" />}
          {tab === "transfer" && <Field label={t.calc_loan_for_fee} value={loan} onChange={setLoan} testId="calc-loan" />}
          {(tab === "yield" || tab === "rvb") && <Field label={t.calc_rent} value={rent} onChange={setRent} testId="calc-rent" />}
          {tab === "yield" && <Field label={t.calc_vacancy} value={vac} onChange={setVac} testId="calc-vacancy" />}
          {tab === "yield" && <Field label={t.calc_costs} value={costs} onChange={setCosts} testId="calc-costs" />}
          {tab === "yield" && <Field label={t.calc_purchase_costs} value={pcosts} onChange={setPcosts} testId="calc-pcosts" />}
          {tab === "rvb" && <>
            <Field label={t.calc_rent_growth} value={rg} onChange={setRg} testId="calc-rg" />
            <Field label={t.calc_appreciation} value={ap} onChange={setAp} testId="calc-ap" />
            <Field label={t.calc_invest} value={inv} onChange={setInv} testId="calc-inv" />
            <Field label={t.calc_maint} value={mt} onChange={setMt} testId="calc-mt" />
            <Field label={t.calc_closing} value={cl} onChange={setCl} testId="calc-cl" />
            <Field label={t.calc_horizon} value={hz} onChange={setHz} testId="calc-hz" />
          </>}
        </div>
        {tab === "transfer" && (
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={household} onChange={(e) => setHousehold(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />{t.calc_household}</label>
        )}

        <dl className="mt-6 grid gap-3 sm:grid-cols-2" aria-live="polite" data-testid="calc-output">
          {tab === "mortgage" && <>
            <Out label={t.calc_monthly} value={baht(m.monthly)} big testId="out-monthly" />
            <Out label={t.calc_loan} value={baht(m.loan)} />
            <Out label={t.calc_down} value={baht(m.down)} />
            <Out label={t.calc_total_interest} value={baht(m.totalInterest)} testId="out-interest" />
            <Out label={t.calc_total_paid} value={baht(m.totalPaid)} />
          </>}
          {tab === "transfer" && <>
            <Out label={t.calc_fee} value={baht(tc.fee)} testId="out-fee" />
            <Out label={tc.sbtApplies ? t.calc_sbt : t.calc_stamp} value={baht(tc.sbtApplies ? tc.sbt : tc.stamp)} testId="out-sbt" />
            <Out label={t.calc_wht} value={baht(tc.withholding)} testId="out-wht" />
            <Out label={t.calc_mfee} value={baht(tc.mortgageFee)} />
            <Out label={t.calc_total} value={baht(tc.total)} big testId="out-total" />
          </>}
          {tab === "yield" && <>
            <Out label={t.calc_gross_yield} value={`${fmt(y.gross, 2)}%`} big testId="out-gross" />
            <Out label={t.calc_net_yield} value={`${fmt(y.netPct, 2)}%`} testId="out-net" />
            <Out label={t.calc_payback} value={y.paybackYears == null ? "—" : fmt(y.paybackYears, 1)} />
          </>}
          {tab === "rvb" && <>
            <Out label={t.calc_monthly} value={baht(rvb.monthlyPayment)} />
            <Out label={rvb.breakEven ? t.calc_breakeven : t.calc_no_breakeven} value={rvb.breakEven ? String(rvb.breakEven) : "—"} big testId="out-breakeven" />
          </>}
        </dl>

        {tab === "transfer" && <p className="mt-3 text-xs text-muted">{t.calc_seller_side}: {baht(tc.sellerSide)}</p>}
        {tab === "rvb" && (
          <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t.calc_tab_rvb}>
            <table className="w-full min-w-[420px] text-sm" data-testid="rvb-table">
              <thead><tr className="border-b border-line text-left text-muted"><th className="py-2">{t.calc_year}</th><th className="py-2 text-right">{t.calc_buy_net}</th><th className="py-2 text-right">{t.calc_rent_net}</th></tr></thead>
              <tbody>{rvb.rows.filter((r) => r.year % 5 === 0 || r.year === 1 || r.year === rvb.rows.length).map((r) => <tr key={r.year} className="border-b border-line"><td className="py-2">{r.year}</td><td className="py-2 text-right">{baht(r.buyNet)}</td><td className="py-2 text-right">{baht(r.rentNet)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-4 text-xs text-muted">{t.calc_rates_note}: {t.rate_transfer_fee_pct} {rates.transfer_fee_pct}% · {t.rate_stamp_pct} {rates.stamp_pct}% · {t.rate_sbt_pct} {rates.sbt_pct}% · {t.rate_mortgage_fee_pct} {rates.mortgage_fee_pct}%</p>
    </div>
  );
}
