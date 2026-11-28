"use client";

import { useMemo, useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { livingScore, type LivingInput } from "@/lib/living/score";
import { mortgage } from "@/lib/calc/finance";

/** ผู้ใช้ใส่รายได้เอง → คำนวณภาระผ่อน (ดาวน์ 10% / 30 ปี) แล้วรวมเข้าคะแนน — ข้อมูลรายได้ไม่ถูกส่งไป server */
export function LivingBurden({ t, base, price, rate }: { t: Dict; base: LivingInput; price: number; rate: number }) {
  const [income, setIncome] = useState("");
  const out = useMemo(() => {
    const inc = Number(income.replace(/,/g, ""));
    if (!(inc > 0)) return null;
    const m = mortgage({ price, downPct: 10, annualPct: rate, years: 30 });
    return { payment: m.monthly, score: livingScore({ ...base, monthlyPaymentThb: m.monthly, monthlyIncomeThb: inc }) };
  }, [income, base, price, rate]);
  return (
    <div className="mt-5 rounded-2xl border border-dashed border-line p-3" data-testid="living-burden">
      <label className="block text-sm font-medium">{t.pls_income}<input inputMode="numeric" value={income} onChange={(e) => setIncome(e.target.value)} className="field mt-1 max-w-xs" data-testid="pls-income" /></label>
      <p className="mt-1 text-xs text-muted">{t.pls_burden_calc}</p>
      {out && <p className="mt-2 text-sm" aria-live="polite" data-testid="pls-burden-out">{t.calc_monthly}: <b>฿{Math.round(out.payment).toLocaleString()}</b> · {t.pls_burden}: <b data-testid="pls-burden-score">{out.score.factors.burden}</b> · {t.pls_title}: <b data-testid="pls-total">{out.score.score}</b></p>}
    </div>
  );
}
