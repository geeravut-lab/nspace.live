"use server";

import { revalidatePath } from "next/cache";
import { isAdminUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needStaff, needUser, notify, type Result } from "@/lib/engage/server";
import { DOCS_BUCKET } from "@/lib/trust/server";

const SUBJECTS = ["identity", "agent", "title_deed"] as const;

export async function createVerificationAction(input: { subject: string; listingId?: string; referenceNo?: string }): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    if (!(SUBJECTS as readonly string[]).includes(input.subject)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    let listingId: string | null = null;
    if (input.subject === "title_deed") {
      if (!isUuid(input.listingId)) return { ok: false, code: "err_listing_notfound" };
      const { data: l } = await admin.from("listings").select("id, owner_id").eq("id", input.listingId).maybeSingle();
      if (!l || l.owner_id !== user.id) return { ok: false, code: "err_listing_notfound" };
      listingId = l.id;
    }
    const ref = input.referenceNo ? cleanText(input.referenceNo, 60) : null;
    if (input.referenceNo && !ref) return { ok: false, code: "err_message_invalid" };
    // ที่ยังไม่จบ (draft/pending) ของเรื่องเดียวกัน → ใช้ฉบับเดิม ไม่สร้างซ้ำ
    let q = admin.from("verifications").select("id").eq("user_id", user.id).eq("subject", input.subject).in("status", ["draft", "pending"]);
    q = listingId ? q.eq("listing_id", listingId) : q.is("listing_id", null);
    const { data: open } = await q.limit(1);
    if (open?.length) return { ok: true, id: open[0].id };
    const ins = await admin.from("verifications").insert({ user_id: user.id, subject: input.subject, listing_id: listingId, reference_no: ref }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("verification_failed");
    revalidatePath("/verify");
    return { ok: true, id: ins.data[0].id };
  } catch (e) {
    return fail(e);
  }
}

export async function submitVerificationAction(id: string, referenceNo?: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("verifications").select("id, user_id, status, doc_paths").eq("id", id).maybeSingle();
    if (!v || v.user_id !== user.id) return { ok: false, code: "err_unknown" };
    if (v.status !== "draft" && v.status !== "rejected") return { ok: false, code: "err_verif_state" };
    if (!v.doc_paths.length) return { ok: false, code: "err_verif_no_docs" };
    const ref = referenceNo ? cleanText(referenceNo, 60) : null;
    const up = await admin.from("verifications").update({ status: "pending", submitted_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null, review_note: null, ...(ref ? { reference_no: ref } : {}) }).eq("id", id).in("status", ["draft", "rejected"]).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("verification_update_failed");
    await audit({ by: user.id, action: "verify.submit", entity: "verifications", entityId: id });
    revalidatePath("/verify");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteVerificationDocAction(id: string, path: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || typeof path !== "string") return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("verifications").select("id, user_id, status, doc_paths").eq("id", id).maybeSingle();
    if (!v || v.user_id !== user.id || (path !== "*" && !v.doc_paths.includes(path))) return { ok: false, code: "err_unknown" };
    if (v.status !== "draft" && v.status !== "rejected") return { ok: false, code: "err_verif_state" };
    const gone: string[] = path === "*" ? v.doc_paths : [path];
    await admin.storage.from(DOCS_BUCKET).remove(gone);
    const up = await admin.from("verifications").update({ doc_paths: v.doc_paths.filter((p: string) => !gone.includes(p)) }).eq("id", id).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("verification_update_failed");
    for (const g of gone) await admin.from("doc_access_log").insert({ verification_id: id, actor_id: user.id, action: "delete", doc_path: g });
    revalidatePath("/verify");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** เจ้าหน้าที่ขอลิงก์ดูเอกสาร (อายุ 60 วินาที) — ทุกครั้งมีบันทึกว่าใครเปิดไฟล์ไหน */
export async function viewVerificationDocAction(id: string, path: string): Promise<Result<{ url: string }>> {
  try {
    const user = await needStaff();
    if (!isUuid(id) || typeof path !== "string") return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("verifications").select("id, doc_paths").eq("id", id).maybeSingle();
    if (!v || !v.doc_paths.includes(path)) return { ok: false, code: "err_unknown" };
    const signed = await admin.storage.from(DOCS_BUCKET).createSignedUrl(path, 60);
    if (signed.error || !signed.data?.signedUrl) throw signed.error ?? new Error("sign_failed");
    await admin.from("doc_access_log").insert({ verification_id: id, actor_id: user.id, action: "view", doc_path: path });
    await audit({ by: user.id, role: "staff", action: "verify.doc_view", entity: "verifications", entityId: id });
    return { ok: true, url: signed.data.signedUrl };
  } catch (e) {
    return fail(e);
  }
}

export async function decideVerificationAction(id: string, decision: "verified" | "rejected", note?: string): Promise<Result> {
  try {
    const user = await needStaff();
    if (!isUuid(id) || !["verified", "rejected"].includes(decision)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 500) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    if (decision === "rejected" && !n) return { ok: false, code: "err_reject_reason" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("verifications").select("id, user_id, subject, listing_id, status").eq("id", id).maybeSingle();
    if (!v || v.status !== "pending") return { ok: false, code: "err_verif_state" };
    if (v.user_id === user.id) return { ok: false, code: "err_self_action" }; // ห้ามตรวจเอกสารของตัวเอง
    if (v.subject === "agent" && decision === "verified" && !(await isAdminUser(user.id))) return { ok: false, code: "err_forbidden" };
    const now = new Date().toISOString();
    const up = await admin.from("verifications").update({ status: decision, reviewed_by: user.id, reviewed_at: now, review_note: n }).eq("id", id).eq("status", "pending").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("verification_update_failed");
    if (decision === "verified") {
      if (v.subject === "identity") {
        const r = await admin.from("profiles").update({ identity_verified_at: now }).eq("id", v.user_id).select("id");
        if (r.error || r.data?.length !== 1) throw r.error ?? new Error("profile_update_failed");
      } else if (v.subject === "agent") {
        const { data: p } = await admin.from("profiles").select("roles").eq("id", v.user_id).maybeSingle();
        const roles: string[] = Array.from(new Set([...(p?.roles ?? []), "agent"]));
        const r = await admin.from("profiles").update({ agent_verified_at: now, identity_verified_at: now, roles }).eq("id", v.user_id).select("id");
        if (r.error || r.data?.length !== 1) throw r.error ?? new Error("profile_update_failed");
      } else if (v.listing_id) {
        const r = await admin.from("listings").update({ title_verified_at: now }).eq("id", v.listing_id).select("id");
        if (r.error || r.data?.length !== 1) throw r.error ?? new Error("listing_update_failed");
      }
    }
    await notify(v.user_id, decision === "verified" ? "verification_verified" : "verification_rejected", "/verify", { subject: v.subject });
    await audit({ by: user.id, role: "staff", action: `verify.${decision}`, entity: "verifications", entityId: id, detail: { subject: v.subject } });
    revalidatePath("/admin/trust");
    revalidatePath("/verify");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
