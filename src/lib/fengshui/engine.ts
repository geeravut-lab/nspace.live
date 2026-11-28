import {
  DISCLAIMER, FLAG_BY_ID, FLAG_GROUPS_INTERIOR, FLAG_GROUPS_LOCATION, LAND_SHAPE_SCORE, MANSION_SCORE, PAIR_SCORE, ROOT_SCORE, STAR_SCORE,
  elementRelation, mansionOf, pairKey, sectorOf, type Element, type FlagDef, type LandShape, type MansionStar, type Sector,
} from "./data";
import { annualChart, computeKua, digitRoot, flyingStarChart, houseGuaOf, periodOf, solarYear, type ChartKind, type Gender } from "./core";

export type PropertyKind = "detached_house" | "townhouse" | "condo" | "shophouse" | "land" | "office" | "retail" | "hotel" | "factory" | "pool_villa";

export type FengShuiInput = {
  propertyType: PropertyKind;
  facingDeg: number | null;
  facingSource?: "door" | "balcony" | "road" | "user";
  buildYear?: number | null;
  renovationYear?: number | null;
  floorNumber?: number | null;
  unitNumber?: string | null;
  landShape?: LandShape | null;
  flags?: string[];
  flagsRemedied?: string[];
  owner?: { birthDate?: string | null; gender?: Gender | null } | null;
  evaluationDate?: string;
};

export type Grade = "A+" | "A" | "B" | "C" | "D" | "F";
export type Msg = { th: string; en: string };
export type Item = { id: string; th: string; en: string; fix?: string };

export const SCHEMA = "feng-shui-result.v1";

export function gradeOf(score: number): Grade {
  if (score >= 90) return "A+";
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  return "F";
}
export const GRADE_LABEL: Record<Grade, Msg> = {
  "A+": { th: "ดีเยี่ยม", en: "Excellent" }, A: { th: "ดีมาก", en: "Very Good" }, B: { th: "ดี", en: "Good" },
  C: { th: "ปานกลาง", en: "Fair" }, D: { th: "ควรปรับแก้", en: "Needs Remedies" }, F: { th: "ไม่แนะนำ (หากไม่แก้ไข)", en: "Not Recommended" },
};

export const CHART_LABEL: Record<ChartKind, { score: number; th: string; en: string }> = {
  wang_shan_wang_xiang: { score: 10, th: "旺山旺向 (คนดี ทรัพย์ดี)", en: "Prosperous mountain & facing" },
  double_facing: { score: 5, th: "雙星會向 (ทรัพย์ดี คนอ่อน)", en: "Double stars at facing" },
  double_sitting: { score: 3, th: "雙星會坐 (คนดี ทรัพย์อ่อน)", en: "Double stars at sitting" },
  reversed: { score: -6, th: "上山下水 (กลับด้าน)", en: "Reversed mountain & water" },
  other: { score: 0, th: "ผังทั่วไป", en: "Ordinary chart" },
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const pct = (v: number, lo: number, hi: number) => clamp(((v - lo) / (hi - lo)) * 100, 0, 100);

// ─── เลขบ้าน ───
export function numerologyScore(unit: string | null | undefined, floor: number | null | undefined) {
  if (!unit && floor == null) return null;
  let v = 0;
  const notes: Msg[] = [];
  if (unit) {
    const { root } = digitRoot(unit);
    const digits = (unit.match(/\d/g) ?? []).join("");
    v += ROOT_SCORE[root] ?? 0;
    const has = (s: string) => digits.includes(s);
    if (/4$/.test(digits) || has("14") || has("24") || has("44")) { v -= 2; notes.push({ th: "เลขลงท้าย/มี 4 (เสียงพ้อง 死 ในความเชื่อจีน)", en: "Contains 4 (sounds like 'death' in Chinese belief)" }); }
    if (has("13")) v -= 0.5;
    if (has("58")) v -= 0.5;
    if (has("168")) { v += 1.5; notes.push({ th: "มี 168 (一路發)", en: "Contains 168 (prosperity all the way)" }); }
    else if (has("8")) v += 1;
    if (has("9")) v += 1;
    if (has("28") || has("18") || has("38")) v += 0.5;
    if (has("66")) v += 0.5;
  }
  if (floor != null) {
    let f = 0;
    if ([4, 14, 24].includes(floor)) f -= 2;
    if ([8, 9, 18, 28].includes(floor)) f += 1;
    v += clamp(f, -3, 3);
  }
  return { value: clamp(v, -5, 5), notes };
}

// ─── ผลลัพธ์ ───
export type PartKey = "form" | "shape" | "eightMansions" | "facingGeneral" | "flyingStar" | "annual" | "numerology" | "thai";
export type Aspect = "direction" | "element" | "location" | "interior";

export type FengShuiResult = {
  schema: typeof SCHEMA;
  provider: string;
  score: number;
  grade: Grade;
  confidence: number;
  aspects: Record<Aspect, number | null>;
  parts: Partial<Record<PartKey, number>>;
  weights: Partial<Record<PartKey, number>>;
  facing: { deg: number | null; sector: Sector | null; sitDeg: number | null; sitMountain?: string; faceMountain?: string };
  houseGua?: { sector: Sector; name: string; element: Element; group: "east" | "west" };
  owner?: { kua: number; group: "east" | "west"; element: Element; doorStar?: MansionStar; match?: boolean; lichunBoundary: boolean };
  period?: number;
  chart?: { kind: ChartKind; label: Msg; base: Record<string, number>; mountain: Record<string, number>; water: Record<string, number> };
  annual?: { year: number; doorStar: number; at: Record<string, number> };
  numerology?: { value: number; notes: Msg[] };
  strengths: Item[];
  warnings: Item[];
  remedies: Item[];
  notes: string[];
  disclaimer: Msg;
  evaluationDate: string;
};

type Weights = Record<PartKey, number>;
function pickWeights(t: PropertyKind, hasOwner: boolean): Weights {
  if (t === "land") return { form: 55, shape: 20, eightMansions: 0, facingGeneral: 5, flyingStar: 10, annual: 0, numerology: 5, thai: 5 };
  if (hasOwner) return { form: 40, shape: 10, eightMansions: 15, facingGeneral: 0, flyingStar: 15, annual: 5, numerology: 10, thai: 5 };
  return { form: 45, shape: 10, eightMansions: 0, facingGeneral: 5, flyingStar: 20, annual: 5, numerology: 10, thai: 5 };
}

const GENERAL_FACING: Record<Sector, number> = { N: 2, NE: 0, E: 2, SE: 1, S: 2, SW: -1, W: -2, NW: 0 };

function sumFlags(ids: string[], groups: string[]) {
  let s = 0;
  for (const id of ids) {
    const f = FLAG_BY_ID.get(id);
    if (f && groups.includes(f.group)) s += f.sign * f.w * 2;
  }
  return s;
}

export function analyze(input: FengShuiInput): FengShuiResult {
  const evaluationDate = input.evaluationDate ?? new Date().toISOString().slice(0, 10);
  const flags = [...new Set(input.flags ?? [])].filter((id) => FLAG_BY_ID.has(id));
  const remedied = new Set(input.flagsRemedied ?? []);
  const notes: string[] = [];
  const strengths: Item[] = [];
  const warnings: Item[] = [];
  const remedies: Item[] = [];

  const facing = input.facingDeg == null ? null : ((input.facingDeg % 360) + 360) % 360;
  const sit = facing == null ? null : (facing + 180) % 360;
  const facingSector = facing == null ? null : sectorOf(facing);
  const houseGua = sit == null ? undefined : houseGuaOf(sit);
  const owner = input.owner?.birthDate && input.owner.gender ? computeKua(input.owner.birthDate, input.owner.gender) : null;
  if (owner?.lichunBoundary) notes.push("LICHUN_BOUNDARY");

  const buildYear = input.renovationYear ?? input.buildYear ?? null;
  const periodYear = buildYear ?? null;
  const period = periodYear != null ? periodOf(periodYear) : null;
  const chart = sit != null && period != null ? flyingStarChart(period, sit) : null;
  if (chart?.kongWang) { notes.push("KONG_WANG"); warnings.push({ id: "KONG_WANG", th: "ทิศอยู่บนรอยต่อภูเขา (空亡) ผลคลาดเคลื่อนได้ — ควรวัดองศาใหม่", en: "Facing sits on a mountain boundary (Kong Wang) — re-measure the compass" }); }
  else if (chart?.nearBoundary) notes.push("NEAR_BOUNDARY");

  const evalYear = solarYear(evaluationDate).year;
  const annual = annualChart(evalYear);
  const parts: Partial<Record<PartKey, number>> = {};

  // Form School
  const locSum = sumFlags(flags, FLAG_GROUPS_LOCATION);
  const intSum = sumFlags(flags, FLAG_GROUPS_INTERIOR);
  const formAll = clamp(50 + locSum + intSum, 0, 100);
  parts.form = formAll;
  const locationScore = clamp(50 + locSum, 0, 100);
  const interiorBase = clamp(50 + intSum, 0, 100);
  for (const id of flags) {
    const f = FLAG_BY_ID.get(id) as FlagDef;
    if (f.sign > 0 && f.w >= 3) strengths.push({ id, th: f.th, en: f.en });
    if (f.sign < 0 && f.w >= 3 && !remedied.has(id)) {
      warnings.push({ id, th: f.th, en: f.en });
      if (f.fix) remedies.push({ id, th: f.fix, en: f.fix, fix: f.fix });
    }
  }

  // Shape
  const shape = input.landShape ?? null;
  const shapeV = shape ? LAND_SHAPE_SCORE[shape] : null;
  if (shapeV != null) parts.shape = pct(shapeV, -8, 8);

  // Eight Mansions
  let doorStar: MansionStar | undefined;
  let match: boolean | undefined;
  let elementScore: number | null = null;
  if (owner && houseGua && facingSector) {
    match = owner.group === houseGua.group;
    doorStar = mansionOf(owner.kua, facingSector);
    parts.eightMansions = pct((match ? 10 : -10) + MANSION_SCORE[doorStar] , -14, 14);
    const rel = elementRelation(houseGua.element, owner.element);
    elementScore = pct(rel.score, -4, 4);
    (match ? strengths : warnings).push(match
      ? { id: "HOUSE_OWNER_MATCH", th: "กลุ่มทิศของบ้านเข้ากับเจ้าของ", en: "House direction group matches the owner" }
      : { id: "HOUSE_OWNER_MISMATCH", th: "กลุ่มทิศของบ้านไม่เข้ากับเจ้าของ", en: "House direction group does not match the owner" });
  } else if (facingSector) {
    parts.facingGeneral = pct(GENERAL_FACING[facingSector] + (period === 9 && facingSector === "N" ? 1 : 0), -4, 4);
  }

  // Flying star
  let flyingV: number | null = null;
  if (chart) {
    const f = chart.facePalace;
    const chartInfo = CHART_LABEL[chart.kind];
    let v = chartInfo.score;
    v += PAIR_SCORE[pairKey(chart.mountain[f], chart.water[f])] ?? 0;
    v += PAIR_SCORE[pairKey(chart.mountain.C, chart.water.C)] ?? 0;
    v += STAR_SCORE[chart.water[f]] ?? 0;
    flyingV = pct(v, -15, 18);
    if (chart.period <= 7) flyingV *= 0.8;
    parts.flyingStar = flyingV;
    (chartInfo.score > 0 ? strengths : chartInfo.score < 0 ? warnings : []).push({ id: `CHART_${chart.kind}`, th: chartInfo.th, en: chartInfo.en });
    if (chart.kind === "reversed") remedies.push({ id: "CHART_REMEDY", th: "ผังกลับด้าน: เสริมรูปลักษณ์ น้ำ/ที่โล่งด้านหน้า พนัก/ภูเขาด้านหลัง", en: "Reversed chart: add water/open space in front and backing behind" });
  }

  // Annual
  let annualDoor: number | undefined;
  if (facingSector) {
    annualDoor = annual[facingSector];
    parts.annual = pct(STAR_SCORE[annualDoor] ?? 0, -4, 3);
    if (annualDoor === 5) warnings.push({ id: "ANNUAL_FIVE_YELLOW_DOOR", th: `ปี ${evalYear + 0}: ดาว 5 เหลืองตกที่ทิศหน้า/ประตู`, en: `Year ${evalYear}: Five Yellow star at the door sector` });
  }

  // Numerology
  const num = numerologyScore(input.unitNumber ?? null, input.floorNumber ?? null);
  if (num) parts.numerology = pct(num.value, -5, 5);

  // Thai
  parts.thai = clamp(50 + (flags.includes("INT_STAIR_ODD_STEPS") ? 10 : 0) + (flags.includes("INT_GOOD_LIGHT_AIR") ? 10 : 0), 0, 100);

  // รวมคะแนน
  const weights = pickWeights(input.propertyType, Boolean(owner));
  let wsum = 0;
  let acc = 0;
  for (const k of Object.keys(parts) as PartKey[]) {
    const w = weights[k];
    if (!w) continue;
    wsum += w;
    acc += (parts[k] as number) * w;
  }
  let score = wsum > 0 ? acc / wsum : 50;

  // caps
  const hasMajorNeg = flags.some((id) => {
    const f = FLAG_BY_ID.get(id);
    return f && f.sign < 0 && f.w >= 5 && !remedied.has(id);
  });
  if (hasMajorNeg) score = Math.min(score, 79);
  if (chart?.kind === "reversed") score = Math.min(score, 74);
  score = Math.round(clamp(score, 0, 100));

  // confidence
  let confidence = 1;
  if (facing == null) confidence -= 0.3;
  if (input.facingSource === "user" || input.facingSource === "road") confidence -= 0.1;
  if (chart?.nearBoundary) confidence -= 0.15;
  if (buildYear == null) confidence -= 0.2;
  if (flags.length < 5) confidence -= 0.15;
  if (!owner) confidence -= 0.1;
  confidence = Math.round(clamp(confidence, 0, 1) * 100) / 100;

  // 4 มิติ
  const dirParts = [parts.eightMansions ?? parts.facingGeneral, parts.flyingStar].filter((x): x is number => x != null);
  const direction = dirParts.length ? Math.round(dirParts.reduce((a, b) => a + b, 0) / dirParts.length) : null;
  const elemParts = [elementScore, parts.annual].filter((x): x is number => x != null);
  const element = elementScore != null ? Math.round(elemParts.reduce((a, b) => a + b, 0) / elemParts.length) : null;
  const locParts = [locationScore, parts.shape].filter((x): x is number => x != null);
  const location = flags.some((id) => FLAG_GROUPS_LOCATION.includes(FLAG_BY_ID.get(id)!.group)) || shapeV != null
    ? Math.round(locParts.reduce((a, b) => a + b, 0) / locParts.length)
    : null;
  const intParts = [interiorBase, parts.numerology].filter((x): x is number => x != null);
  const interior = flags.some((id) => FLAG_GROUPS_INTERIOR.includes(FLAG_BY_ID.get(id)!.group)) || num
    ? Math.round(intParts.reduce((a, b) => a + b, 0) / intParts.length)
    : null;

  return {
    schema: SCHEMA, provider: "builtin", score, grade: gradeOf(score), confidence,
    aspects: { direction, element, location, interior },
    parts, weights,
    facing: { deg: facing, sector: facingSector, sitDeg: sit, sitMountain: chart?.sitMountain, faceMountain: chart?.faceMountain },
    houseGua: houseGua ? { sector: houseGua.sector, name: houseGua.name, element: houseGua.element, group: houseGua.group } : undefined,
    owner: owner ? { kua: owner.kua, group: owner.group, element: owner.element, doorStar, match, lichunBoundary: owner.lichunBoundary } : undefined,
    period: period ?? undefined,
    chart: chart ? { kind: chart.kind, label: { th: CHART_LABEL[chart.kind].th, en: CHART_LABEL[chart.kind].en }, base: chart.base, mountain: chart.mountain, water: chart.water } : undefined,
    annual: annualDoor != null ? { year: evalYear, doorStar: annualDoor, at: annual } : undefined,
    numerology: num ?? undefined,
    strengths: strengths.slice(0, 8), warnings: warnings.slice(0, 10), remedies: remedies.slice(0, 8),
    notes, disclaimer: DISCLAIMER, evaluationDate,
  };
}
