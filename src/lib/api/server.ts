import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hashKey, parseBearer } from "./keys";
import { createLimiter } from "./limits";
import { problemsOf } from "./schema";

export type Partner = { id: string; name: string; monthly_quota: number; hard_limit: number; rate_per_min: number; keyId: string };
const limiter = createLimiter(60_000);
const MAX_BODY = 20_000;

function json(body: unknown, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } });
}
const err = (status: number, code: string, message: string, rid: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  json({ error: { code, message, request_id: rid, ...extra } }, status, { "X-Request-Id": rid, ...headers });

/** ตรวจ API key → พาร์ตเนอร์ (key ถูกเพิกถอน/พาร์ตเนอร์ถูกระงับ = ปฏิเสธ) */
export async function authenticate(req: Request): Promise<{ partner: Partner } | { error: NextResponse }> {
  const rid = randomUUID();
  const key = parseBearer(req.headers.get("authorization"));
  if (!key) return { error: err(401, "unauthorized", "Missing or malformed API key. Send 'Authorization: Bearer nsk_live_…'.", rid, {}, { "WWW-Authenticate": "Bearer" }) };
  const admin = supabaseAdmin();
  const { data: k } = await admin.from("api_keys").select("id, partner_id, revoked_at, last_used_at").eq("key_hash", hashKey(key)).maybeSingle();
  if (!k || k.revoked_at) return { error: err(401, "unauthorized", "Invalid or revoked API key.", rid, {}, { "WWW-Authenticate": "Bearer" }) };
  const { data: p } = await admin.from("api_partners").select("id, name, status, monthly_quota, hard_limit, rate_per_min").eq("id", k.partner_id).maybeSingle();
  if (!p || p.status !== "active") return { error: err(403, "partner_suspended", "This partner account is not active.", rid) };
  if (!k.last_used_at || Date.now() - new Date(k.last_used_at).getTime() > 60_000) void admin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.id).then(() => undefined);
  return { partner: { id: p.id, name: p.name, monthly_quota: p.monthly_quota, hard_limit: p.hard_limit, rate_per_min: p.rate_per_min, keyId: k.id } };
}

/**
 * ลำดับ: key → อัตราต่อนาที → อ่าน/ตรวจ body (422 ไม่คิดเงิน) → โควตา (429) → คำนวณ
 * ไม่บันทึกเนื้อหาคำขอ (ไม่มีวันเกิด/เลขที่บ้านในฐานข้อมูลหรือ log) — เก็บเฉพาะตัวนับต่อ endpoint
 */
export async function handleApi<S extends z.ZodType>(req: Request, endpoint: string, schema: S, run: (input: z.infer<S>) => unknown): Promise<NextResponse> {
  const rid = randomUUID();
  try {
    const a = await authenticate(req);
    if ("error" in a) return a.error;
    const { partner } = a;
    const rl = limiter.hit(partner.keyId, partner.rate_per_min);
    const rlh = { "X-Request-Id": rid, "X-RateLimit-Limit": String(partner.rate_per_min), "X-RateLimit-Remaining": String(rl.remaining) };
    if (!rl.ok) return err(429, "rate_limited", "Too many requests per minute.", rid, { retry_after_seconds: Math.ceil(rl.resetMs / 1000) }, { ...rlh, "Retry-After": String(Math.ceil(rl.resetMs / 1000)) });
    const ct = req.headers.get("content-type") ?? "";
    if (!ct.toLowerCase().startsWith("application/json")) return err(415, "unsupported_media_type", "Content-Type must be application/json.", rid, {}, rlh);
    const raw = await req.text();
    if (raw.length > MAX_BODY) return err(413, "payload_too_large", `Body must be ≤ ${MAX_BODY} bytes.`, rid, {}, rlh);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return err(400, "invalid_json", "Body is not valid JSON.", rid, {}, rlh); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return err(422, "validation_failed", "The request body is invalid.", rid, { problems: problemsOf(parsed.error) }, rlh);
    let result: unknown;
    try { result = run(parsed.data); } catch (e) {
      if (e instanceof ApiProblem) return err(422, e.code, e.message, rid, { problems: e.problems }, rlh);
      throw e;
    }
    const q = await supabaseAdmin().rpc("api_bump_usage", { p_partner: partner.id, p_endpoint: endpoint });
    if (q.error) throw q.error;
    const u = q.data as { allowed: boolean; reason?: string; used: number; limit: number };
    if (!u.allowed) return err(429, "quota_exceeded", "The monthly hard limit for this partner has been reached.", rid, { used: u.used, limit: u.limit }, rlh);
    return json({ request_id: rid, data: result }, 200, { ...rlh, "X-Quota-Used": String(u.used), "X-Quota-Included": String(partner.monthly_quota), "X-Quota-Hard-Limit": String(u.limit) });
  } catch (e) {
    console.error("[api] failed:", (e as Error)?.message);
    return err(500, "internal_error", "Unexpected error.", rid);
  }
}

export class ApiProblem extends Error {
  constructor(public code: string, message: string, public problems: { path: string; message: string }[] = []) { super(message); }
}
