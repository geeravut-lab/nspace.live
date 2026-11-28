import { FLIGHT_ORDER, HOME_PALACE, HOUSE_GUA, KUA_ELEMENT, KUA_GROUP, MOUNTAIN_NAMES, mountainIndex, mountainPalace, OPPOSITE, polarity, sectorOf, type Palace, type Sector } from "./data";

export type Gender = "male" | "female";

/** ปีสุริยคติจีน (เริ่มลี่ชุน ≈ 4 ก.พ.) — คืน [ปีที่ปรับแล้ว, เตือนถ้าเกิดวันที่ 3–5 ก.พ.] */
export function solarYear(date: string | Date): { year: number; lichunBoundary: boolean } {
  const d = typeof date === "string" ? new Date(date + (date.length <= 10 ? "T00:00:00Z" : "")) : date;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const before = m === 1 || (m === 2 && day < 4);
  return { year: before ? y - 1 : y, lichunBoundary: m === 2 && day >= 3 && day <= 5 };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const to19 = (v: number) => (v === 0 ? 9 : v);
/** ดาวกลางประจำปี = กัวของชาย */
export const centerStarOfYear = (y: number) => to19(mod(11 - mod(y, 9), 9));

export type KuaResult = { kua: number; rawKua: number; group: "east" | "west"; element: ReturnType<typeof elementOf>; year: number; lichunBoundary: boolean };
const elementOf = (kua: number) => KUA_ELEMENT[kua];

export function computeKua(birthDate: string, gender: Gender): KuaResult {
  const { year, lichunBoundary } = solarYear(birthDate);
  const raw = gender === "male" ? centerStarOfYear(year) : to19(mod(mod(year, 9) + 4, 9));
  const kua = raw === 5 ? (gender === "male" ? 2 : 8) : raw;
  return { kua, rawKua: raw, group: KUA_GROUP[kua], element: elementOf(kua), year, lichunBoundary };
}

/** ยุค 1–9 จากปี ค.ศ. */
export function periodOf(year: number): number {
  return Math.floor(mod(year - 1864, 180) / 20) + 1;
}

/** เหินดาวจากเลขกลาง ทิศทาง +1/−1 */
export function fly(center: number, dir: 1 | -1): Record<Palace, number> {
  const out = {} as Record<Palace, number>;
  FLIGHT_ORDER.forEach((p, i) => {
    out[p] = ((center - 1 + dir * i) % 9 + 9) % 9 + 1;
  });
  return out;
}

export type ChartKind = "wang_shan_wang_xiang" | "double_facing" | "double_sitting" | "reversed" | "other";
export type FlyingChart = {
  period: number;
  sitDeg: number;
  sitMountain: string;
  faceMountain: string;
  sitPalace: Sector;
  facePalace: Sector;
  k: number;
  base: Record<Palace, number>;
  mountain: Record<Palace, number>;
  water: Record<Palace, number>;
  kind: ChartKind;
  nearBoundary: boolean;
  kongWang: boolean;
};

export function flyingStarChart(period: number, sitDeg: number): FlyingChart {
  const sitIdx = mountainIndex(sitDeg);
  const sitPalace = mountainPalace(sitIdx);
  const k = sitIdx % 3;
  const faceIdx = (sitIdx + 12) % 24;
  const facePalace = OPPOSITE[sitPalace];
  const base = fly(period, 1);
  const ms = base[sitPalace];
  const ws = base[facePalace];
  const homeOf = (n: number): Palace => HOME_PALACE[n === 5 ? period : n];
  const mDir = polarity(homeOf(ms), k);
  const wDir = polarity(homeOf(ws), k);
  const mountain = fly(ms, mDir);
  const water = fly(ws, wDir);
  const P = period;
  let kind: ChartKind = "other";
  if (mountain[sitPalace] === P && water[facePalace] === P) kind = "wang_shan_wang_xiang";
  else if (mountain[facePalace] === P && water[facePalace] === P) kind = "double_facing";
  else if (mountain[sitPalace] === P && water[sitPalace] === P) kind = "double_sitting";
  else if (mountain[facePalace] === P && water[sitPalace] === P) kind = "reversed";
  // ใกล้รอยต่อภูเขา
  const within = mod(sitDeg - 337.5, 15);
  const edge = Math.min(within, 15 - within);
  return {
    period, sitDeg: mod(sitDeg, 360), sitMountain: MOUNTAIN_NAMES[sitIdx], faceMountain: MOUNTAIN_NAMES[faceIdx],
    sitPalace, facePalace, k, base, mountain, water, kind, nearBoundary: edge <= 3, kongWang: edge <= 1.5,
  };
}

/** ดาวประจำปี: เหิน forward จากดาวกลางปี */
export function annualChart(year: number) {
  return fly(centerStarOfYear(year), 1);
}

export function houseGuaOf(sitDeg: number) {
  return { sector: sectorOf(sitDeg), ...HOUSE_GUA[sectorOf(sitDeg)] };
}

/** เลขรากบ้านเลขที่ (บวกทุกหลักรวมหลังทับ) */
export function digitRoot(s: string): { sum: number; root: number } {
  const digits = (s.match(/\d/g) ?? []).map(Number);
  const sum = digits.reduce((a, b) => a + b, 0);
  let r = sum;
  while (r > 9) r = String(r).split("").reduce((a, b) => a + Number(b), 0);
  return { sum, root: r };
}
