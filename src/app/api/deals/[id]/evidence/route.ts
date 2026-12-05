import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/engage/server";
import { isStaffUser } from "@/lib/listings/server";
import { sniffDoc } from "@/lib/trust/server";
import { featureEnabled } from "@/lib/flags/server";
import { DEAL_BUCKET, MAX_EVIDENCE, MAX_EVIDENCE_BYTES } from "@/lib/deals/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const sameOrigin = (req: Request) => { const o = req.headers.get("origin"); return !o || new URL(o).host === new URL(req.url).host; };

/** อัปโหลดหลักฐานปิดดีล (multipart: file) — เจ้าของดีลเท่านั้น ขณะสถานะ open; ตรวจชนิดจากไบต์จริง */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    if (!(await featureEnabled("deals"))) return json({ error: "err_feature_off" }, 403);
    const { id } = await ctx.params;
    if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
    if (!sameOrigin(req)) return json({ error: "forbidden_origin" }, 403);
    const admin = supabaseAdmin();
    const { data: d } = await admin.from("deals").select("id, owner_id, status, evidence_paths, updated_at").eq("id", id).maybeSingle();
    if (!d || d.owner_id !== user.id) return json({ error: "err_unknown" }, 404);
    if (d.status !== "open") return json({ error: "err_deal_state" }, 409);
    const have = (d.evidence_paths ?? []) as string[];
    if (have.length >= MAX_EVIDENCE) return json({ error: "err_deal_evidence_max" }, 409);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > MAX_EVIDENCE_BYTES) return json({ error: "err_image_too_big" }, 413);
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = sniffDoc(bytes);
    if (!kind) return json({ error: "err_image_type" }, 415);
    const path = `${id}/${randomUUID().replace(/-/g, "").slice(0, 20)}.${kind.ext}`;
    const up = await admin.storage.from(DEAL_BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false, cacheControl: "0" });
    if (up.error) throw up.error;
    // เพิ่มเข้าอาร์เรย์แบบมีเงื่อนไข (สถานะต้องยัง open และแถวต้องไม่ถูกแก้ระหว่างนี้ — updated_at เปลี่ยนทุกครั้งที่แก้) — กันอัปโหลดซ้อน
    const upd = await admin.from("deals").update({ evidence_paths: [...have, path] }).eq("id", id).eq("status", "open").eq("updated_at", d.updated_at).select("id");
    if (upd.error || upd.data?.length !== 1) {
      await admin.storage.from(DEAL_BUCKET).remove([path]);
      return json({ error: "err_deal_state" }, 409);
    }
    await audit({ by: user.id, role: "owner", action: "deal.evidence_add", entity: "deals", entityId: id });
    return json({ ok: true, count: have.length + 1 });
  } catch (e) {
    console.error("[deal-evidence] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}

/** ลบหลักฐานตามลำดับ (?i=) — เจ้าของ ขณะ open */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return json({ error: "err_not_signed_in" }, 401);
  if (!sameOrigin(req)) return json({ error: "forbidden_origin" }, 403);
  const { id } = await ctx.params;
  const i = Number(new URL(req.url).searchParams.get("i"));
  if (!isUuid(id) || !Number.isInteger(i) || i < 0) return json({ error: "err_unknown" }, 404);
  const admin = supabaseAdmin();
  const { data: d } = await admin.from("deals").select("owner_id, status, evidence_paths, updated_at").eq("id", id).maybeSingle();
  if (!d || d.owner_id !== user.id) return json({ error: "err_unknown" }, 404);
  if (d.status !== "open") return json({ error: "err_deal_state" }, 409);
  const have = (d.evidence_paths ?? []) as string[];
  if (i >= have.length) return json({ error: "err_unknown" }, 404);
  const next = have.filter((_, k) => k !== i);
  const upd = await admin.from("deals").update({ evidence_paths: next }).eq("id", id).eq("status", "open").eq("updated_at", d.updated_at).select("id");
  if (upd.error || upd.data?.length !== 1) return json({ error: "err_deal_state" }, 409);
  await admin.storage.from(DEAL_BUCKET).remove([have[i]]);
  return json({ ok: true, count: next.length });
}

/** ดูหลักฐาน (?i=) — เจ้าของ/ผู้ซื้อของดีล หรือเจ้าหน้าที่ — ลิงก์ชั่วคราว 60 วินาที */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return json({ error: "err_not_signed_in" }, 401);
  const { id } = await ctx.params;
  const i = Number(new URL(req.url).searchParams.get("i") ?? 0);
  if (!isUuid(id) || !Number.isInteger(i) || i < 0) return json({ error: "err_unknown" }, 404);
  const admin = supabaseAdmin();
  const { data: d } = await admin.from("deals").select("owner_id, buyer_id, evidence_paths").eq("id", id).maybeSingle();
  const path = ((d?.evidence_paths ?? []) as string[])[i];
  if (!d || !path) return json({ error: "err_unknown" }, 404);
  if (d.owner_id !== user.id && d.buyer_id !== user.id && !(await isStaffUser(user.id)) && !(await isAdminUser(user.id))) return json({ error: "err_unknown" }, 404);
  const signed = await admin.storage.from(DEAL_BUCKET).createSignedUrl(path, 60);
  if (!signed.data?.signedUrl) return json({ error: "err_unknown" }, 500);
  return NextResponse.redirect(signed.data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
