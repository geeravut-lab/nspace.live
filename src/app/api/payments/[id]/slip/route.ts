import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/engage/server";
import { isStaffUser } from "@/lib/listings/server";
import { sniffDoc } from "@/lib/trust/server";
import { canUploadSlip, MAX_SLIP_BYTES } from "@/lib/pay/rules";
import { trackEvent } from "@/lib/analytics/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const BUCKET = "payment-slips";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** อัปโหลดสลิป (multipart: file) — เจ้าของรายการเท่านั้น → สถานะ "รอตรวจ" จริง (ไม่อนุมัติเอง) */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    const { id } = await ctx.params;
    if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);
    const admin = supabaseAdmin();
    const { data: p } = await admin.from("payments").select("id, user_id, status, slip_path").eq("id", id).maybeSingle();
    if (!p || p.user_id !== user.id) return json({ error: "err_unknown" }, 404);
    if (!canUploadSlip(p.status)) return json({ error: "err_pay_state" }, 409);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > MAX_SLIP_BYTES) return json({ error: "err_image_too_big" }, 413);
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = sniffDoc(bytes);
    if (!kind || kind.ext === "pdf") return json({ error: "err_image_type" }, 415);
    const path = `${user.id}/${id}/${randomUUID().replace(/-/g, "").slice(0, 20)}.${kind.ext}`;
    const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false, cacheControl: "0" });
    if (up.error) throw up.error;
    const upd = await admin.from("payments").update({ status: "awaiting_review", slip_path: path, slip_uploaded_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null, review_note: null }).eq("id", id).in("status", ["awaiting_payment", "rejected"]).select("id");
    if (upd.error || upd.data?.length !== 1) {
      await admin.storage.from(BUCKET).remove([path]);
      return json({ error: "err_pay_state" }, 409);
    }
    if (p.slip_path) await admin.storage.from(BUCKET).remove([p.slip_path]);
    await audit({ by: user.id, role: "customer", action: "payment.slip", entity: "payments", entityId: id });
    await trackEvent("payment_submitted", user.id);
    return json({ ok: true });
  } catch (e) {
    console.error("[slip] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}

/** ดูสลิป: เจ้าของรายการหรือเจ้าหน้าที่ — ลิงก์ชั่วคราว 60 วินาที */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return json({ error: "err_not_signed_in" }, 401);
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
  const admin = supabaseAdmin();
  const { data: p } = await admin.from("payments").select("user_id, slip_path").eq("id", id).maybeSingle();
  if (!p?.slip_path) return json({ error: "err_unknown" }, 404);
  if (p.user_id !== user.id && !(await isStaffUser(user.id)) && !(await isAdminUser(user.id))) return json({ error: "err_unknown" }, 404);
  const signed = await admin.storage.from(BUCKET).createSignedUrl(p.slip_path, 60);
  if (!signed.data?.signedUrl) return json({ error: "err_unknown" }, 500);
  return NextResponse.redirect(signed.data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
