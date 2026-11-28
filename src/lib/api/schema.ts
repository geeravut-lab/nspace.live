import { z } from "zod";
import { FLAG_BY_ID, LAND_SHAPES } from "@/lib/fengshui/data";
import type { FengShuiInput, PropertyKind } from "@/lib/fengshui/engine";

z.config({ jitless: true });

const KINDS = ["detached_house", "townhouse", "condo", "shophouse", "land", "office", "retail", "hotel", "factory", "pool_villa"] as const satisfies readonly PropertyKind[];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => { const d = new Date(s + "T00:00:00Z"); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "1900-01-01" && s <= new Date().toISOString().slice(0, 10); }, "invalid_date");
const person = z.object({ birth_date: date, gender: z.enum(["male", "female"]) }).strict();

export const propertySchema = z.object({
  type: z.enum(KINDS),
  facing_deg: z.number().min(0).max(360).nullable().optional(),
  facing_source: z.enum(["door", "balcony", "road", "user"]).optional(),
  build_year: z.number().int().min(1800).max(2100).nullable().optional(),
  renovation_year: z.number().int().min(1800).max(2100).nullable().optional(),
  floor_number: z.number().int().min(-5).max(200).nullable().optional(),
  unit_number: z.string().max(20).nullable().optional(),
  land_shape: z.enum(LAND_SHAPES).nullable().optional(),
  flags: z.array(z.string().max(60)).max(100).optional(),
  flags_remedied: z.array(z.string().max(60)).max(100).optional(),
  evaluation_date: date.optional(),
}).strict();

export const analyzeSchema = z.object({ property: propertySchema, owner: person.optional() }).strict();
export const matchSchema = z.object({ property: propertySchema, buyer: person, household: z.array(person.extend({ label: z.string().max(30).optional() }).strict()).max(8).optional() }).strict();

export type Problem = { path: string; message: string };

/** รหัส flag ที่ไม่รู้จัก = ปฏิเสธ (ไม่ปล่อยให้เงียบหาย) */
export function unknownFlags(p: z.infer<typeof propertySchema>): string[] {
  return [...(p.flags ?? []), ...(p.flags_remedied ?? [])].filter((id) => !FLAG_BY_ID.has(id));
}

export function toEngineInput(p: z.infer<typeof propertySchema>, owner?: { birth_date: string; gender: "male" | "female" } | null): FengShuiInput {
  return {
    propertyType: p.type, facingDeg: p.facing_deg ?? null, facingSource: p.facing_source, buildYear: p.build_year ?? null, renovationYear: p.renovation_year ?? null,
    floorNumber: p.floor_number ?? null, unitNumber: p.unit_number ?? null, landShape: p.land_shape ?? null, flags: p.flags, flagsRemedied: p.flags_remedied,
    owner: owner ? { birthDate: owner.birth_date, gender: owner.gender } : null, evaluationDate: p.evaluation_date,
  };
}

export function problemsOf(e: z.ZodError): Problem[] {
  return e.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message }));
}
