// ประมาณราคาตลาดเบื้องต้น (AVM แบบเทียบทรัพย์ใกล้เคียง) — ฟังก์ชันบริสุทธิ์
// ไม่ใช่การประเมินโดยผู้ประเมินที่ได้รับอนุญาต: ใช้ราคาประกาศขายต่อหน่วยพื้นที่ของทรัพย์ประเภท/จังหวัด(เขต)เดียวกัน
export type Comp = { id: string; district: string | null; areaSqm: number | null; areaSqw: number | null; priceThb: number };
export type Target = { id: string; type: string; district: string | null; areaSqm: number | null; areaSqw: number | null; priceThb: number | null };
export type AvmResult = { n: number; scope: "district" | "province"; unit: "sqm" | "sqw"; ppu: number; low: number; mid: number; high: number; confidence: "low" | "medium" | "high"; position: "below" | "within" | "above" | null; pctVsMid: number | null };

export const MIN_COMPS = 3;
export const isSqw = (type: string) => type === "land";

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** ตัดค่าผิดปกติด้วยรั้ว Tukey (เมื่อมีอย่างน้อย 5 รายการ) */
export function trim(values: number[]): number[] {
  const s = [...values].sort((a, b) => a - b);
  if (s.length < 5) return s;
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1;
  return s.filter((v) => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
}

export function estimate(t: Target, comps: Comp[]): AvmResult | null {
  const unit: "sqm" | "sqw" = isSqw(t.type) ? "sqw" : "sqm";
  const area = unit === "sqw" ? t.areaSqw : t.areaSqm;
  if (!area || area <= 0) return null;
  const ppuOf = (c: Comp) => { const a = unit === "sqw" ? c.areaSqw : c.areaSqm; return a && a > 0 && c.priceThb > 0 && c.id !== t.id ? c.priceThb / a : null; };
  const valid = comps.map((c) => ({ c, p: ppuOf(c) })).filter((x): x is { c: Comp; p: number } => x.p != null);
  const sameDistrict = t.district ? valid.filter((x) => x.c.district === t.district) : [];
  const useDistrict = sameDistrict.length >= MIN_COMPS;
  const pool = trim((useDistrict ? sameDistrict : valid).map((x) => x.p));
  if (pool.length < MIN_COMPS) return null;
  const mid = quantile(pool, 0.5), p25 = quantile(pool, 0.25), p75 = quantile(pool, 0.75);
  const res: AvmResult = {
    n: pool.length, scope: useDistrict ? "district" : "province", unit, ppu: Math.round(mid),
    low: Math.round(p25 * area), mid: Math.round(mid * area), high: Math.round(p75 * area),
    confidence: pool.length >= 10 ? "high" : pool.length >= 5 ? "medium" : "low", position: null, pctVsMid: null,
  };
  if (t.priceThb && t.priceThb > 0) {
    res.pctVsMid = Math.round(((t.priceThb - res.mid) / res.mid) * 1000) / 10;
    res.position = t.priceThb < res.low ? "below" : t.priceThb > res.high ? "above" : "within";
  }
  return res;
}
