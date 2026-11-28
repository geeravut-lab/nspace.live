import "server-only";
import { z } from "zod";
import { analyze } from "@/lib/fengshui/engine";
import { analyzeSchema, matchSchema, toEngineInput, unknownFlags } from "./schema";
import { ApiProblem } from "./server";

const summarize = (r: ReturnType<typeof analyze>) => ({ ...r, provider: "nspace" });

function checkFlags(p: Parameters<typeof unknownFlags>[0]) {
  const bad = unknownFlags(p);
  if (bad.length) throw new ApiProblem("unknown_flags", "Some flag ids are not recognised.", bad.slice(0, 20).map((id) => ({ path: "property.flags", message: `unknown flag: ${id}` })));
}

export function runAnalyze(i: z.infer<typeof analyzeSchema>) {
  checkFlags(i.property);
  return summarize(analyze(toEngineInput(i.property, i.owner)));
}

export function runMatch(i: z.infer<typeof matchSchema>) {
  checkFlags(i.property);
  const buyer = summarize(analyze(toEngineInput(i.property, i.buyer)));
  const household = (i.household ?? []).map((m, idx) => {
    const r = analyze(toEngineInput(i.property, m));
    return { label: m.label ?? `member_${idx + 1}`, score: r.score, grade: r.grade, confidence: r.confidence, owner: r.owner, aspects: r.aspects };
  });
  const scores = [buyer.score, ...household.map((h) => h.score)];
  return { buyer, household, summary: { people: scores.length, average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length), lowest: Math.min(...scores) }, schema: "feng-shui-match.v1" };
}
