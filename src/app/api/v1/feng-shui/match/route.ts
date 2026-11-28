import { handleApi } from "@/lib/api/server";
import { matchSchema } from "@/lib/api/schema";
import { runMatch } from "@/lib/api/feng";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** POST /api/v1/feng-shui/match — คะแนนเฉพาะบุคคล + สมาชิกครอบครัว (ไม่เก็บวันเกิด) */
export async function POST(req: Request) { return handleApi(req, "match", matchSchema, runMatch); }
