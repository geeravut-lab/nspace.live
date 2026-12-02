import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, isUuid } from "@/lib/engage/server";
import { sniffDoc } from "@/lib/trust/server";
import { isStaffOrAdmin, myProvider, notifyStaff } from "@/lib/services/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const BUCKET = "provider-docs";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** อัปโหลดเอกสารผู้ให้บริการ (บัตร/ทะเบียนนิติบุคคล/ใบอนุญาต/ประกันภัย) → สถานะ "รอตรวจ" จริง (เจ้าหน้าที่ตรวจ) */
export async function POST(req: Request) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);
    const prov = await myProvider(user.id);
    if (!prov) return json({ error: "err_svc_notfound" }, 404);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const kind = String(form?.get("kind") ?? "");
    if (!["id_card", "company_reg", "license", "insurance", "other"].includes(kind)) return json({ error: "err_unknown" }, 400);
    const label = form?.get("label") ? cleanText(String(form.get("label")), 120) : null;
    if (form?.get("label") && !label) return json({ error: "err_message_invalid" }, 400);
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > 4 * 1024 * 1024) return json({ error: "err_image_too_big" }, 413);
    const admin = supabaseAdmin();
    const { count } = await admin.from("provider_credentials").select("id", { count: "exact", head: true }).eq("provider_id", prov.id);
    if ((count ?? 0) >= 12) return json({ error: "err_svc_too_many" }, 409);
    const bytes = Buffer.from(await file.arrayBuffer());
    const sniff = sniffDoc(bytes);
    if (!sniff) return json({ error: "err_image_type" }, 415);
    const path = `${prov.id}/${randomUUID().replace(/-/g, "").slice(0, 24)}.${sniff.ext}`;
    const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: sniff.mime, upsert: false, cacheControl: "0" });
    if (up.error) throw up.error;
    const ins = await admin.from("provider_credentials").insert({ provider_id: prov.id, kind, label, storage_path: path }).select("id");
    if (ins.error || ins.data?.length !== 1) { await admin.storage.from(BUCKET).remove([path]); throw ins.error ?? new Error("cred_failed"); }
    await notifyStaff("svc_cred_uploaded", "/admin/services/providers", `svccu:${ins.data[0].id}`, {});
    await audit({ by: user.id, role: "customer", action: "service.credential_upload", entity: "provider_credentials", entityId: ins.data[0].id as string, detail: { kind } });
    return json({ ok: true, id: ins.data[0].id });
  } catch (e) {
    console.error("[provider-cred] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}

/** ดูเอกสาร: เจ้าของเอกสารหรือเจ้าหน้าที่ — ลิงก์ชั่วคราว 60 วินาที */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return json({ error: "err_not_signed_in" }, 401);
  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) return json({ error: "err_unknown" }, 404);
  const admin = supabaseAdmin();
  const { data: c } = await admin.from("provider_credentials").select("storage_path, provider_id").eq("id", id).maybeSingle();
  if (!c) return json({ error: "err_unknown" }, 404);
  const { data: p } = await admin.from("service_providers").select("owner_user").eq("id", c.provider_id).maybeSingle();
  if (p?.owner_user !== user.id && !(await isStaffOrAdmin(user.id))) return json({ error: "err_unknown" }, 404);
  const signed = await admin.storage.from(BUCKET).createSignedUrl(c.storage_path, 60);
  if (!signed.data?.signedUrl) return json({ error: "err_unknown" }, 500);
  return NextResponse.redirect(signed.data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
