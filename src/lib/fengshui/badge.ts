import type { Aspect, Grade } from "./engine";
export type MatchBadge = { score: number; grade: Grade; personal: boolean; confidence: number; aspects: Record<Aspect, number | null> };
const GRADE_KEYS = { "A+": "grade_Aplus", A: "grade_A", B: "grade_B", C: "grade_C", D: "grade_D", F: "grade_F" } as const;
export const gradeKey = (g: Grade) => GRADE_KEYS[g];
