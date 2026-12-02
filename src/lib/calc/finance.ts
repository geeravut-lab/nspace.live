// ตัวคำนวณการเงินอสังหาฯ — ฟังก์ชันบริสุทธิ์ (ประมาณการเท่านั้น ไม่ใช่คำแนะนำทางภาษี/กฎหมาย)
export type Rates = {
  transfer_fee_pct: number;      // ค่าธรรมเนียมการโอน (% ของราคาประเมิน/ราคาขายที่สูงกว่า)
  mortgage_fee_pct: number;      // ค่าจดจำนอง (% ของวงเงินกู้)
  mortgage_fee_cap: number;      // เพดานค่าจดจำนอง (บาท)
  stamp_pct: number;             // อากรแสตมป์ (กรณีไม่เสียภาษีธุรกิจเฉพาะ)
  sbt_pct: number;               // ภาษีธุรกิจเฉพาะ (รวมภาษีท้องถิ่น)
  sbt_years: number;             // ถือครองไม่ถึงกี่ปีจึงเสียภาษีธุรกิจเฉพาะ
  default_interest_pct: number;  // ดอกเบี้ยตั้งต้นของเครื่องคำนวณ
  default_ltv_pct: number;       // วงเงินกู้ต่อราคา (LTV) ตั้งต้น
};

export const DEFAULT_RATES: Rates = {
  transfer_fee_pct: 2, mortgage_fee_pct: 1, mortgage_fee_cap: 200_000, stamp_pct: 0.5, sbt_pct: 3.3, sbt_years: 5,
  default_interest_pct: 4.5, default_ltv_pct: 90,
};

const RANGES: Record<keyof Rates, [number, number]> = {
  transfer_fee_pct: [0, 10], mortgage_fee_pct: [0, 5], mortgage_fee_cap: [0, 5_000_000], stamp_pct: [0, 5], sbt_pct: [0, 10], sbt_years: [0, 30],
  default_interest_pct: [0, 25], default_ltv_pct: [10, 110],
};
export const RATE_KEYS = Object.keys(DEFAULT_RATES) as (keyof Rates)[];

/** อ่านอัตราจากฐานข้อมูลอย่างกว้าง: ค่านอกช่วง/ผิดชนิด → ใช้ค่าเริ่มต้นของช่องนั้น */
export function parseRates(raw: unknown): Rates {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_RATES };
  for (const k of RATE_KEYS) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= RANGES[k][0] && v <= RANGES[k][1]) out[k] = v;
  }
  return out;
}
export function ratesProblem(raw: Record<string, unknown>): string | null {
  for (const k of RATE_KEYS) {
    const v = raw[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < RANGES[k][0] || v > RANGES[k][1]) return k;
  }
  return null;
}

/** งวดผ่อนต่อเดือน (PMT) — ดอกเบี้ยคงที่ */
export function monthlyPayment(principal: number, annualPct: number, years: number): number {
  const n = Math.round(years * 12);
  if (!(principal > 0) || n <= 0) return 0;
  const r = annualPct / 100 / 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function mortgage(opts: { price: number; downPct: number; annualPct: number; years: number }) {
  const down = (opts.price * opts.downPct) / 100;
  const loan = Math.max(0, opts.price - down);
  const monthly = monthlyPayment(loan, opts.annualPct, opts.years);
  const total = monthly * Math.round(opts.years * 12);
  return { down, loan, monthly, totalPaid: total, totalInterest: Math.max(0, total - loan) };
}

/** ยอดเงินกู้คงเหลือหลังผ่อนครบ k งวด */
export function balanceAfter(principal: number, annualPct: number, years: number, months: number): number {
  const r = annualPct / 100 / 12;
  const pmt = monthlyPayment(principal, annualPct, years);
  if (r === 0) return Math.max(0, principal - pmt * months);
  return Math.max(0, principal * Math.pow(1 + r, months) - pmt * ((Math.pow(1 + r, months) - 1) / r));
}

// ภาษีเงินได้หัก ณ ที่จ่ายจากการขายอสังหาฯ (บุคคลธรรมดา) — วิธีเฉลี่ยตามปีที่ถือครอง
const HELD_DEDUCT: Record<number, number> = { 1: 92, 2: 84, 3: 77, 4: 71, 5: 65, 6: 60, 7: 55 }; // %; 8 ปีขึ้นไป = 50
const BRACKETS: [number, number][] = [[150_000, 0], [150_000, 0.05], [200_000, 0.1], [250_000, 0.15], [250_000, 0.2], [1_000_000, 0.25], [3_000_000, 0.3], [Infinity, 0.35]];
const PERSONAL_ALLOWANCE = 60_000;

export function progressiveTax(income: number): number {
  let left = Math.max(0, income);
  let tax = 0;
  for (const [width, rate] of BRACKETS) {
    const part = Math.min(left, width);
    tax += part * rate;
    left -= part;
    if (left <= 0) break;
  }
  return tax;
}

export function withholdingTax(assessed: number, yearsHeld: number): number {
  const yrs = Math.max(1, Math.min(20, Math.ceil(yearsHeld)));
  const deductPct = yrs >= 8 ? 50 : HELD_DEDUCT[yrs];
  const net = assessed * (1 - deductPct / 100);
  const perYear = Math.max(0, net / yrs - PERSONAL_ALLOWANCE);
  return progressiveTax(perYear) * yrs;
}

export type TransferInput = { price: number; appraised?: number | null; yearsHeld: number; loan?: number; rates: Rates; inHouseholdOver1y?: boolean };
export function transferCosts(i: TransferInput) {
  const base = Math.max(i.price, i.appraised ?? 0);
  const fee = (base * i.rates.transfer_fee_pct) / 100;
  const sbtApplies = i.yearsHeld < i.rates.sbt_years && !i.inHouseholdOver1y;
  const sbt = sbtApplies ? (base * i.rates.sbt_pct) / 100 : 0;
  const stamp = sbtApplies ? 0 : (base * i.rates.stamp_pct) / 100;
  const wht = withholdingTax(i.appraised ?? i.price, i.yearsHeld);
  const mortgageFee = i.loan ? Math.min(i.rates.mortgage_fee_cap, (i.loan * i.rates.mortgage_fee_pct) / 100) : 0;
  return { base, fee, sbt, stamp, withholding: wht, mortgageFee, sellerSide: sbt + stamp + wht, total: fee + sbt + stamp + wht + mortgageFee, sbtApplies };
}

export function rentalYield(opts: { price: number; monthlyRent: number; vacancyPct?: number; annualCosts?: number; purchaseCosts?: number }) {
  const gross = opts.price > 0 ? ((opts.monthlyRent * 12) / opts.price) * 100 : 0;
  const effectiveRent = opts.monthlyRent * 12 * (1 - (opts.vacancyPct ?? 0) / 100);
  const net = effectiveRent - (opts.annualCosts ?? 0);
  const invested = opts.price + (opts.purchaseCosts ?? 0);
  return { gross, net, netPct: invested > 0 ? (net / invested) * 100 : 0, paybackYears: net > 0 ? invested / net : null };
}

export type RentVsBuyInput = {
  price: number; downPct: number; annualPct: number; loanYears: number; monthlyRent: number; rentGrowthPct: number; appreciationPct: number;
  investReturnPct: number; maintenancePct: number; closingPct: number; horizonYears: number;
};
/** เปรียบเทียบต้นทุนสะสมสุทธิของ "ซื้อ" กับ "เช่า" รายปี — คืนปีที่ซื้อเริ่มถูกกว่า (ถ้ามี) */
export function rentVsBuy(i: RentVsBuyInput) {
  const loan = i.price * (1 - i.downPct / 100);
  const down = i.price - loan;
  const pmt = monthlyPayment(loan, i.annualPct, i.loanYears);
  const rows: { year: number; buyNet: number; rentNet: number }[] = [];
  let breakEven: number | null = null;
  for (let y = 1; y <= i.horizonYears; y++) {
    const months = Math.min(y * 12, i.loanYears * 12);
    const paid = pmt * months;
    const bal = balanceAfter(loan, i.annualPct, i.loanYears, months);
    const value = i.price * Math.pow(1 + i.appreciationPct / 100, y);
    const sellCost = value * 0.03;
    const upfront = down + (i.price * i.closingPct) / 100;
    const buyNet = upfront + paid + (i.price * i.maintenancePct) / 100 * y - (value - bal - sellCost);
    let rent = 0;
    for (let k = 0; k < y; k++) rent += i.monthlyRent * 12 * Math.pow(1 + i.rentGrowthPct / 100, k);
    const investGain = upfront * (Math.pow(1 + i.investReturnPct / 100, y) - 1);
    const rentNet = rent - investGain;
    rows.push({ year: y, buyNet: Math.round(buyNet), rentNet: Math.round(rentNet) });
    if (breakEven == null && buyNet < rentNet) breakEven = y;
  }
  return { rows, breakEven, monthlyPayment: pmt };
}

// ───────── เครื่องมือ "วางแผนการเงินบ้านหลังใหม่" (เฟส 12 ชุดเล็ก) — ประมาณการเท่านั้น ─────────
export type MonthSplit = { month: number; payment: number; interest: number; principal: number; balance: number; interestPct: number; principalPct: number };

/** แยกงวดที่ k (1..n) ว่าเป็นเงินต้นเท่าไร/ดอกเบี้ยเท่าไร (ดอกเบี้ยคงที่ ผ่อนเท่ากันทุกงวด) */
export function splitAt(principal: number, annualPct: number, years: number, month: number): MonthSplit {
  const n = Math.round(years * 12);
  const m = Math.min(Math.max(1, Math.round(month)), Math.max(1, n));
  const payment = monthlyPayment(principal, annualPct, years);
  if (!(principal > 0) || n <= 0) return { month: m, payment: 0, interest: 0, principal: 0, balance: 0, interestPct: 0, principalPct: 0 };
  const before = balanceAfter(principal, annualPct, years, m - 1);
  const interest = (before * annualPct) / 100 / 12;
  const prin = Math.min(before, payment - interest);
  const balance = Math.max(0, before - prin);
  return { month: m, payment, interest, principal: prin, balance, interestPct: payment > 0 ? (interest / payment) * 100 : 0, principalPct: payment > 0 ? (prin / payment) * 100 : 0 };
}

export type YearRow = { year: number; balance: number; cumPrincipal: number; cumInterest: number };
/** ตารางรายปี (ปีที่ 0 = เริ่มกู้) — ยอดคงเหลือ + เงินต้น/ดอกเบี้ยสะสม */
export function yearlySchedule(principal: number, annualPct: number, years: number): YearRow[] {
  const yrs = Math.min(60, Math.max(0, Math.round(years)));
  if (!(principal > 0) || yrs <= 0) return [];
  const pay = monthlyPayment(principal, annualPct, yrs);
  const rows: YearRow[] = [{ year: 0, balance: principal, cumPrincipal: 0, cumInterest: 0 }];
  for (let y = 1; y <= yrs; y++) {
    const bal = y === yrs ? 0 : balanceAfter(principal, annualPct, yrs, y * 12);
    const cumPrincipal = principal - bal;
    rows.push({ year: y, balance: bal, cumPrincipal, cumInterest: Math.max(0, pay * y * 12 - cumPrincipal) });
  }
  return rows;
}

/** เงินก้อนแรก = ดาวน์ + ค่าจดจำนอง + ค่าโอนฝั่งผู้ซื้อ (ค่าตั้งต้นแบ่งจ่ายครึ่งหนึ่ง — ตามตกลงได้) */
export function upfrontCosts(i: { price: number; loan: number; rates: Rates; transferBuyerShare?: number }) {
  const share = Math.min(1, Math.max(0, i.transferBuyerShare ?? 0.5));
  const down = Math.max(0, i.price - i.loan);
  const mortgageFee = i.loan > 0 ? Math.min(i.rates.mortgage_fee_cap, (i.loan * i.rates.mortgage_fee_pct) / 100) : 0;
  const transferFee = (Math.max(0, i.price) * i.rates.transfer_fee_pct) / 100;
  const buyerTransfer = transferFee * share;
  return { down, mortgageFee, transferFee, buyerTransfer, total: down + mortgageFee + buyerTransfer };
}

export type AffordZone = "good" | "caution" | "high";
/** สัดส่วนค่างวดต่อรายได้: ≤30% เขียว · ≤40% เหลือง · มากกว่านั้นแดง (แนวทางทั่วไป ไม่ใช่เกณฑ์ธนาคาร) */
export function affordability(monthly: number, income: number) {
  if (!(income > 0) || !(monthly >= 0)) return null;
  const pct = (monthly / income) * 100;
  const zone: AffordZone = pct <= 30 ? "good" : pct <= 40 ? "caution" : "high";
  return { pct, zone, incomeNeeded40: monthly / 0.4 };
}
