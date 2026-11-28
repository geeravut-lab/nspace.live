// สัญญา (contract) ของผู้ให้บริการฮวงจุ้ยภายนอก — ฟังก์ชันบริสุทธิ์ ใช้ทั้ง server/test
import { z } from "zod";

// CSP ไม่อนุญาต eval: ปิดการคอมไพล์ schema ด้วย new Function (ไม่ได้ลดความถูกต้อง แค่ช้าลงเล็กน้อย)
z.config({ jitless: true });
import { DISCLAIMER } from "./data";
import { SCHEMA, gradeOf, type FengShuiResult } from "./engine";

export const PROVIDERS = ["builtin", "roxyapi", "generic"] as const;
export const MODES = ["off", "primary", "compare"] as const;
export type ProviderId = (typeof PROVIDERS)[number];
export type ProviderMode = (typeof MODES)[number];

const aspect = z.number().min(0).max(100).nullable().optional();
const item = z.object({ id: z.string().max(60).optional(), th: z.string().max(300).optional(), en: z.string().max(300).optional() });
/** รูปแบบผลลัพธ์ที่ยอมรับ (feng-shui-result.v1 แบบย่อ) — ค่านอกช่วงถูกปฏิเสธ ไม่เชื่อ API ภายนอกเต็มที่ */
export const externalResultSchema = z.object({
  schema: z.literal(SCHEMA).optional(),
  score: z.number().min(0).max(100),
  grade: z.string().max(3).optional(),
  confidence: z.number().min(0).max(1).optional(),
  aspects: z.object({ direction: aspect, element: aspect, location: aspect, interior: aspect }).partial().optional(),
  strengths: z.array(item).max(20).optional(),
  warnings: z.array(item).max(20).optional(),
  remedies: z.array(item).max(20).optional(),
});

const text = (s: string | undefined) => (s ?? "").replace(/[<>]/g, "").slice(0, 300);
const items = (xs: z.infer<typeof item>[] | undefined) =>
  (xs ?? []).slice(0, 10).map((x, i) => ({ id: x.id ?? `EXT_${i}`, th: text(x.th ?? x.en), en: text(x.en ?? x.th) })).filter((x) => x.th || x.en);

/** แปลงผลภายนอก → FengShuiResult (ใส่ disclaimer ของเราเสมอ; ไม่ใช้ข้อความ HTML) */
export function mapExternal(json: unknown, provider: string, evaluationDate: string): FengShuiResult | null {
  const p = externalResultSchema.safeParse(json);
  if (!p.success) return null;
  const d = p.data;
  const score = Math.round(d.score);
  return {
    schema: SCHEMA, provider, score, grade: gradeOf(score), confidence: d.confidence ?? 0.5,
    aspects: { direction: d.aspects?.direction ?? null, element: d.aspects?.element ?? null, location: d.aspects?.location ?? null, interior: d.aspects?.interior ?? null },
    parts: {}, weights: {}, facing: { deg: null, sector: null, sitDeg: null },
    strengths: items(d.strengths), warnings: items(d.warnings), remedies: items(d.remedies),
    notes: [], disclaimer: DISCLAIMER, evaluationDate,
  };
}

/** RoxyAPI และบริการที่คล้ายกันมักคืนคะแนนในชื่อต่างกัน — รองรับ score / overall_score / total_score */
export function normalizeRoxy(json: unknown): unknown {
  if (!json || typeof json !== "object") return json;
  const o = json as Record<string, unknown>;
  const raw = o.score ?? o.overall_score ?? o.total_score ?? (o.data as Record<string, unknown> | undefined)?.score;
  if (typeof raw !== "number") return json;
  const scaled = raw <= 10 && o.scale !== 100 ? raw * 10 : raw; // บางบริการให้ 0–10
  return { ...(o.data as object ?? o), score: scaled };
}
