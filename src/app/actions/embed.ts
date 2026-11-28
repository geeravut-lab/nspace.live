"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { verifyEmbedSession } from "@/lib/api/embed";
import { analyzeSchema, problemsOf } from "@/lib/api/schema";
import { runAnalyze } from "@/lib/api/feng";
import { createLimiter } from "@/lib/api/limits";

const limiter = createLimiter(60_000);
type R = { ok: true; result: ReturnType<typeof runAnalyze> } | { ok: false; code: string };

/** คำนวณจาก widget: เซสชันที่เซ็นแล้วเท่านั้น · นับโควตาของพาร์ตเนอร์เป็น endpoint 'embed' · ไม่เก็บข้อมูลที่กรอก */
export async function embedAnalyzeAction(session: string, input: unknown): Promise<R> {
  try {
    const partnerId = verifyEmbedSession(session);
    if (!partnerId) return { ok: false, code: "session_expired" };
    if (!limiter.hit(partnerId, 120).ok) return { ok: false, code: "rate_limited" };
    const parsed = analyzeSchema.safeParse(input);
    if (!parsed.success) return { ok: false, code: problemsOf(parsed.error)[0]?.path ? "invalid_input" : "invalid_input" };
    let result: ReturnType<typeof runAnalyze>;
    try { result = runAnalyze(parsed.data); } catch { return { ok: false, code: "invalid_input" }; }
    const q = await supabaseAdmin().rpc("api_bump_usage", { p_partner: partnerId, p_endpoint: "embed" });
    const u = q.data as { allowed?: boolean } | null;
    if (q.error || !u?.allowed) return { ok: false, code: "quota_exceeded" };
    return { ok: true, result };
  } catch (e) { console.error("[embed]", (e as Error)?.message); return { ok: false, code: "internal_error" }; }
}
