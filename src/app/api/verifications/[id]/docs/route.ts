import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/engage/server";
import { DOCS_BUCKET, MAX_DOCS, MAX_DOC_BYTES, sniffDoc } from "@/lib/trust/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** อัปโหลดเอกสารยืนยัน (multipart: file) — เจ้าของคำขอเท่านั้น · เก็บใน bucket ส่วนตัว · ตรวจชนิดจากไบต์จริง · ชื่อไฟล์สุ่ม */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    const { id } = await ctx.params;
    if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("verifications").select("id, user_id, status, doc_paths").eq("id", id).maybeSingle();
    if (!v || v.user_id !== user.id) return json({ error: "err_unknown" }, 404);
    if (v.status !== "draft" && v.status !== "rejected") return json({ error: "err_verif_state" }, 409);
    if (v.doc_paths.length >= MAX_DOCS) return json({ error: "err_media_limit" }, 409);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > MAX_DOC_BYTES) return json({ error: "err_image_too_big" }, 413);
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = sniffDoc(bytes);
    if (!kind) return json({ error: "err_image_type" }, 415);
    const path = `${user.id}/${id}/${randomUUID().replace(/-/g, "").slice(0, 20)}.${kind.ext}`;
    const up = await admin.storage.from(DOCS_BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false, cacheControl: "0" });
    if (up.error) throw up.error;
    const upd = await admin.from("verifications").update({ doc_paths: [...v.doc_paths, path] }).eq("id", id).select("id");
    if (upd.error || upd.data?.length !== 1) {
      await admin.storage.from(DOCS_BUCKET).remove([path]);
      throw upd.error ?? new Error("verification_update_failed");
    }
    await admin.from("doc_access_log").insert({ verification_id: id, actor_id: user.id, action: "upload", doc_path: path });
    await audit({ by: user.id, action: "verify.doc_upload", entity: "verifications", entityId: id });
    return json({ ok: true, path });
  } catch (e) {
    console.error("[verify-docs] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}
