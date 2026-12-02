"use client";

import { useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import type { Rates } from "@/lib/calc/finance";
import { MortgagePanel } from "./MortgagePanel";

/** วิดเจ็ต "วางแผนการเงินบ้านหลังใหม่" บนหน้าทรัพย์ขาย — ราคามาจากประกาศ แก้ได้ · คำนวณในเครื่อง ไม่ส่งข้อมูลไป server */
export function ListingMortgage({ t, lang, rates, price }: { t: Dict; lang: "th" | "en"; rates: Rates; price: number }) {
  const init = { down: String(100 - rates.default_ltv_pct), rate: String(rates.default_interest_pct), years: "30" };
  const [p, setP] = useState(String(Math.round(price)));
  const [down, setDown] = useState(init.down);
  const [rate, setRate] = useState(init.rate);
  const [years, setYears] = useState(init.years);
  return (
    <section aria-labelledby="m12-h" data-testid="listing-mortgage">
      <h2 id="m12-h" className="gold-rule font-display text-2xl font-semibold">{t.m12_title}</h2>
      <div className="card mt-5 p-4 md:p-6">
        <MortgagePanel t={t} lang={lang} rates={rates} price={p} setPrice={setP} down={down} setDown={setDown} rate={rate} setRate={setRate} years={years} setYears={setYears}
          onReset={() => { setP(String(Math.round(price))); setDown(init.down); setRate(init.rate); setYears(init.years); }}
          compact fullHref={`/calculators?price=${Math.round(price)}`} />
      </div>
    </section>
  );
}
