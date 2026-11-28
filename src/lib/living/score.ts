// Practical Living Score: คะแนนความเหมาะสมในการอยู่อาศัยจริง (แยกจากคะแนนฮวงจุ้ย) — ฟังก์ชันบริสุทธิ์
export type Surroundings = {
  transit_m: number | null;       // ระยะถึงรถไฟฟ้า/สถานีใกล้สุด (เมตร)
  school_m: number | null;
  hospital_m: number | null;
  market_m: number | null;        // ตลาด/ซูเปอร์มาร์เก็ต/ร้านสะดวกซื้อ
  park_m: number | null;
  counts?: { transit?: number; school?: number; hospital?: number; market?: number; park?: number };
};
export type LivingInput = {
  surroundings: Surroundings | null;
  floodRisk: "none" | "minor" | "major" | "unknown" | null;
  noise: "quiet" | "moderate" | "loud" | null;
  condition: "new" | "good" | "fair" | "needs_repair" | null;
  monthlyPaymentThb?: number | null;
  monthlyIncomeThb?: number | null;
};
export type LivingFactor = "travel" | "amenities" | "flood" | "noise" | "condition" | "burden";
export type LivingResult = { score: number; grade: "A" | "B" | "C" | "D"; factors: Partial<Record<LivingFactor, number>>; known: number; total: number; confidence: number };

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
/** ระยะ → คะแนน (ใกล้ = ดี): ≤ near ได้ 100, ≥ far ได้ 0, เส้นตรงระหว่างกลาง */
export const distScore = (m: number | null, near: number, far: number): number | null => (m == null ? null : clamp(100 * (1 - (m - near) / (far - near))));
const avg = (xs: (number | null)[]): number | null => {
  const k = xs.filter((x): x is number => x != null);
  return k.length ? k.reduce((a, b) => a + b, 0) / k.length : null;
};

const WEIGHTS: Record<LivingFactor, number> = { travel: 25, amenities: 20, flood: 15, noise: 10, condition: 15, burden: 15 };

export function livingScore(i: LivingInput): LivingResult {
  const s = i.surroundings;
  const f: Partial<Record<LivingFactor, number>> = {};
  const travel = s ? distScore(s.transit_m, 300, 2500) : null;
  if (travel != null) f.travel = Math.round(travel);
  const amen = s ? avg([distScore(s.school_m, 500, 3000), distScore(s.hospital_m, 800, 5000), distScore(s.market_m, 300, 2000), distScore(s.park_m, 400, 3000)]) : null;
  if (amen != null) f.amenities = Math.round(amen);
  if (i.floodRisk && i.floodRisk !== "unknown") f.flood = { none: 100, minor: 60, major: 15 }[i.floodRisk];
  if (i.noise) f.noise = { quiet: 100, moderate: 65, loud: 25 }[i.noise];
  if (i.condition) f.condition = { new: 100, good: 80, fair: 55, needs_repair: 25 }[i.condition];
  if (i.monthlyPaymentThb != null && i.monthlyIncomeThb != null && i.monthlyIncomeThb > 0) {
    const ratio = i.monthlyPaymentThb / i.monthlyIncomeThb; // ≤ 30% สบาย, ≥ 60% ตึงมาก
    f.burden = Math.round(clamp(100 * (1 - (ratio - 0.3) / 0.3)));
  }
  let wsum = 0, acc = 0;
  for (const k of Object.keys(f) as LivingFactor[]) { wsum += WEIGHTS[k]; acc += (f[k] as number) * WEIGHTS[k]; }
  const known = Object.keys(f).length;
  const score = wsum ? Math.round(acc / wsum) : 0;
  const grade = score >= 80 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : "D";
  return { score, grade, factors: f, known, total: Object.keys(WEIGHTS).length, confidence: Math.round((wsum / 100) * 100) / 100 };
}
