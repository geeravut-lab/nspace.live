import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, isUuid } from "@/lib/engage/server";
import { sniffDoc } from "@/lib/trust/server";
import { canLog } from "@/lib/services/rules";
import { orderAccess } from "@/lib/services/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const BUCKET = "service-media";
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_PER_ORDER = 800;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** อัปโหลดรูปของใบงาน (multipart: file, kind, stage?, caption?, refId?) — สิทธิ์ตามบทบาท+สถานะ; ย่อ/แปลงเป็น WebP ฝั่ง server (ตัดข้อมูล EXIF/GPS); เวลาถ่ายใช้เวลาเซิร์ฟเวอร์ */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    const { id } = await ctx.params;
    if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);
    const a = await orderAccess(user.id, id);
    if (!a) return json({ error: "err_svc_notfound" }, 404);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const kind = String(form?.get("kind") ?? "");
    const stageRaw = String(form?.get("stage") ?? "");
    const stage = ["before", "during", "after"].includes(stageRaw) ? stageRaw : null;
    const refRaw = String(form?.get("refId") ?? "");
    const refId = isUuid(refRaw) ? refRaw : null;
    const caption = form?.get("caption") ? cleanText(String(form.get("caption")), 200) : null;
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > MAX_BYTES) return json({ error: "err_image_too_big" }, 413);

    const { order, viewer } = a;
    const admin = supabaseAdmin();
    // สิทธิ์ตามชนิดรูป
    let ok = false;
    if (kind === "request") ok = viewer === "customer" && ["requested", "matched", "survey", "quoted"].includes(order.status);
    else if (kind === "log") ok = viewer === "provider" && canLog(order.status);
    else if (kind === "fix") {
      if (viewer === "provider" && order.status === "rework" && refId) { const { data } = await admin.from("service_defects").select("id").eq("id", refId).eq("order_id", order.id).maybeSingle(); ok = !!data; }
    } else if (kind === "inspection") {
      if (viewer === "customer" && order.status === "ready_for_inspection" && refId) { const { data } = await admin.from("service_inspection_items").select("id").eq("id", refId).eq("order_id", order.id).maybeSingle(); ok = !!data; }
    } else if (kind === "claim") ok = viewer === "customer" && order.status === "warranty";
    else if (kind === "finding") {
      if (viewer === "provider" && ["in_progress", "warranty"].includes(order.status) && refId) { const { data } = await admin.from("service_findings").select("id").eq("id", refId).eq("order_id", order.id).maybeSingle(); ok = !!data; }
    }
    if (!ok) return json({ error: "err_forbidden" }, 403);
    if (caption === null && form?.get("caption")) return json({ error: "err_message_invalid" }, 400);

    const { count } = await admin.from("service_media").select("id", { count: "exact", head: true }).eq("order_id", order.id);
    if ((count ?? 0) >= MAX_PER_ORDER) return json({ error: "err_svc_too_many" }, 409);

    const bytes = Buffer.from(await file.arrayBuffer());
    const sniff = sniffDoc(bytes);
    if (!sniff || sniff.ext === "pdf") return json({ error: "err_image_type" }, 415);
    let out: Buffer;
    try { out = await sharp(bytes, { failOn: "error" }).rotate().resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(); }
    catch { return json({ error: "err_image_type" }, 415); }
    const path = `${order.id}/${randomUUID().replace(/-/g, "")}.webp`;
    const up = await admin.storage.from(BUCKET).upload(path, out, { contentType: "image/webp", upsert: false, cacheControl: "0" });
    if (up.error) throw up.error;
    const ins = await admin.from("service_media").insert({ order_id: order.id, kind, ref_id: refId, stage, storage_path: path, caption, uploaded_by: user.id }).select("id");
    if (ins.error || ins.data?.length !== 1) { await admin.storage.from(BUCKET).remove([path]); throw ins.error ?? new Error("media_failed"); }
    return json({ ok: true, id: ins.data[0].id });
  } catch (e) {
    console.error("[service-media] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}

/** ลบรูปที่ตัวเองอัปโหลดและยังไม่ผูกกับรายงาน/หลักฐานที่ส่งแล้ว (ยังไม่ส่งรายงาน = แก้ได้) */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return json({ error: "err_not_signed_in" }, 401);
  const { id } = await ctx.params;
  const mediaId = new URL(req.url).searchParams.get("mediaId");
  if (!isUuid(id) || !isUuid(mediaId)) return json({ error: "err_unknown" }, 404);
  const admin = supabaseAdmin();
  const { data: m } = await admin.from("service_media").select("id, storage_path, uploaded_by, log_id, kind").eq("id", mediaId).eq("order_id", id).maybeSingle();
  if (!m || m.uploaded_by !== user.id || m.log_id) return json({ error: "err_unknown" }, 404);
  const del = await admin.from("service_media").delete().eq("id", mediaId).select("id");
  if (del.error || del.data?.length !== 1) return json({ error: "err_unknown" }, 500);
  await admin.storage.from(BUCKET).remove([m.storage_path]);
  return json({ ok: true });
}
