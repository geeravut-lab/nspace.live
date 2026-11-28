import { handleApi } from "@/lib/api/server";
import { analyzeSchema } from "@/lib/api/schema";
import { runAnalyze } from "@/lib/api/feng";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** POST /api/v1/feng-shui/analyze — วิเคราะห์ทรัพย์เดียว (schema feng-shui-result.v1); ดู /developers */
export async function POST(req: Request) { return handleApi(req, "analyze", analyzeSchema, runAnalyze); }
