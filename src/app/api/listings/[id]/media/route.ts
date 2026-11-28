import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { listingPermission, loadListingForActor, MEDIA_BUCKET } from "@/lib/listings/server";
import { MAX_UPLOAD_BYTES, processListingImage, sniffImage } from "@/lib/listings/image";
import { MAX_IMAGES } from "@/lib/listings/constants";
import { ownerCanEdit } from "@/lib/listings/status";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * อัปโหลดรูปประกาศ (multipart: file, kind=image|floorplan)
 * - ต้องเป็นเจ้าของประกาศ/ทีมงาน และแอดมินยังเปิดสิทธิ์ลงประกาศ
 * - ตรวจชนิดจากไบต์จริง · ย่อ · ลายน้ำ · WebP · ตัด EXIF/GPS · เก็บชื่อไฟล์แบบสุ่ม (ห้ามใช้ชื่อจากผู้ใช้)
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return json({ error: "err_not_signed_in" }, 401);
    const { id } = await ctx.params;
    const found = await loadListingForActor(id, user);
    if (!found) return json({ error: "err_listing_notfound" }, 404);
    if (found.actor === "owner") {
      const perm = await listingPermission(user);
      if (!perm.ok) return json({ error: perm.code }, 403);
      if (!ownerCanEdit(found.listing.status)) return json({ error: "err_listing_locked" }, 409);
    }
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const kind = form?.get("kind") === "floorplan" ? "floorplan" : "image";
    if (!(file instanceof File) || file.size === 0) return json({ error: "err_image_type" }, 400);
    if (file.size > MAX_UPLOAD_BYTES) return json({ error: "err_image_too_big" }, 413);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!sniffImage(bytes)) return json({ error: "err_image_type" }, 415);

    const admin = supabaseAdmin();
    const { count } = await admin.from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", id).in("kind", ["image", "floorplan"]);
    if ((count ?? 0) >= MAX_IMAGES + 3) return json({ error: "err_media_limit" }, 409);

    let img;
    try {
      img = await processListingImage(bytes, { watermark: true });
    } catch (e) {
      console.error("[listing-media] process failed:", (e as Error)?.message);
      return json({ error: "err_image_type" }, 415);
    }
    const base = randomUUID().replace(/-/g, "").slice(0, 20);
    const fullPath = `${id}/${base}.webp`;
    const thumbPath = `${id}/${base}-t.webp`;
    const storage = admin.storage.from(MEDIA_BUCKET);
    const up1 = await storage.upload(fullPath, img.full, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    const up2 = await storage.upload(thumbPath, img.thumb, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    if (up1.error || up2.error) {
      console.error("[listing-media] storage failed:", up1.error?.message ?? up2.error?.message);
      await storage.remove([fullPath, thumbPath]);
      return json({ error: "err_save_failed" }, 500);
    }
    const { data: last } = await admin.from("listing_media").select("sort_order").eq("listing_id", id).order("sort_order", { ascending: false }).limit(1);
    const { count: imgCount } = await admin.from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", id).eq("kind", "image");
    const row = {
      listing_id: id, kind, storage_path: fullPath, thumb_path: thumbPath,
      sort_order: (last?.[0]?.sort_order ?? -1) + 1,
      is_cover: kind === "image" && (imgCount ?? 0) === 0,
      width: img.width, height: img.height, bytes: img.full.length,
    };
    const ins = await admin.from("listing_media").insert(row).select("*");
    if (ins.error || ins.data?.length !== 1) {
      await storage.remove([fullPath, thumbPath]);
      console.error("[listing-media] insert failed:", ins.error?.message);
      return json({ error: "err_save_failed" }, 500);
    }
    await audit({ by: user.id, role: found.actor === "staff" ? "admin" : "owner", action: "listing.media_upload", entity: "listing_media", entityId: ins.data[0].id, detail: { kind, bytes: img.full.length } });
    return json({ media: ins.data[0] });
  } catch (e) {
    console.error("[listing-media] failed:", (e as Error)?.message);
    return json({ error: "err_unknown" }, 500);
  }
}
