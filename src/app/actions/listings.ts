"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { trackEvent } from "@/lib/analytics/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { getLang, getUiLang } from "@/lib/i18n/server";
import { attachMatch } from "@/lib/fengshui/match";
import { screenAfterSubmit } from "@/lib/ai/after";
import { enqueueTakraSync } from "@/lib/takra/server";
import {
  getCardsByIds, isStaffUser, listingPermission, loadLegal, loadListingForActor, MEDIA_BUCKET, UUID_RE,
} from "@/lib/listings/server";
import { checkOffers, listingPatchSchema, offersSchema, publicCoord, submitProblems } from "@/lib/listings/schema";
import { canSoftDelete, canTransition, ownerCanEdit, SOFT_DELETE_RETENTION_DAYS } from "@/lib/listings/status";
import { hasField, isIn, OFFER_UNIT, PROPERTY_TYPES, SOURCE_TYPES, type ListingStatus, type OfferType, type PropertyType } from "@/lib/listings/constants";
import type { OfferInput } from "@/lib/listings/legal";
import { makeSlug } from "@/lib/listings/slug";
import type { CardData } from "@/lib/listings/types";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; code: string; problems?: string[] };

async function needUser() {
  const user = await getUser();
  if (!user) throw new Error("err_not_signed_in");
  return user;
}

function fail(e: unknown): { ok: false; code: string } {
  const m = (e as Error)?.message ?? "";
  if (m.startsWith("err_")) return { ok: false, code: m };
  console.error("[listings action] failed:", (e as { code?: string })?.code, m);
  return { ok: false, code: "err_unknown" };
}

/** โหลดประกาศ + ตรวจว่าผู้ใช้เป็นเจ้าของ/ทีมงาน (ไม่ใช่ = โยน err_listing_notfound เหมือนไม่มีอยู่) */
async function need(id: string) {
  const user = await needUser();
  const found = await loadListingForActor(id, user);
  if (!found) throw new Error("err_listing_notfound");
  return { user, ...found };
}

function touch() {
  revalidatePath("/owner");
  revalidatePath("/search");
}

// ───────────────────────── สร้าง / แก้ไข ─────────────────────────
export async function createListingDraftAction(input: { propertyType: string; sourceType: string }): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    const perm = await listingPermission(user);
    if (!perm.ok) return perm;
    if (!isIn(PROPERTY_TYPES, input.propertyType) || !isIn(SOURCE_TYPES, input.sourceType)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    for (let i = 0; i < 3; i++) {
      const slug = makeSlug(input.propertyType, null);
      const { data, error } = await admin
        .from("listings")
        .insert({ slug, owner_id: user.id, created_by: user.id, property_type: input.propertyType, source_type: input.sourceType })
        .select("id");
      if (error?.code === "23505") continue; // slug ชน → สุ่มใหม่
      if (error || data?.length !== 1) throw error ?? new Error("insert_failed");
      await audit({ by: user.id, role: perm.actor === "staff" ? "admin" : "owner", action: "listing.create", entity: "listings", entityId: data[0].id, detail: { type: input.propertyType, source: input.sourceType } });
      await trackEvent("listing_created", user.id);
      touch();
      return { ok: true, id: data[0].id };
    }
    throw new Error("slug_collision");
  } catch (e) {
    return fail(e);
  }
}

export async function saveListingAction(id: string, patchRaw: unknown): Promise<Result<{ savedAt: string }>> {
  try {
    const { user, listing, actor } = await need(id);
    if (actor === "owner") {
      const perm = await listingPermission(user);
      if (!perm.ok) return perm;
      if (!ownerCanEdit(listing.status)) return { ok: false, code: "err_listing_locked" };
    }
    const parsed = listingPatchSchema.safeParse(patchRaw);
    if (!parsed.success) return { ok: false, code: "err_listing_invalid" };
    const p = parsed.data;

    // แยกคอลัมน์สาธารณะ กับส่วนตัว
    const { address_line, house_number, lat, lng, ...pub } = p;
    const update: Record<string, unknown> = { ...pub };
    const priv: Record<string, unknown> = {};
    if (address_line !== undefined) priv.address_line = address_line;
    if (house_number !== undefined) priv.house_number = house_number;
    if (lat !== undefined || lng !== undefined) {
      const precision = p.location_precision ?? listing.location_precision;
      // พิกัดจริงเก็บใน listing_private; พิกัดสาธารณะปัดตามความแม่นยำที่เลือก
      priv.lat_exact = lat === undefined ? undefined : lat;
      priv.lng_exact = lng === undefined ? undefined : lng;
      update.lat = lat == null ? null : publicCoord(lat, precision);
      update.lng = lng == null ? null : publicCoord(lng, precision);
    } else if (p.location_precision !== undefined) {
      const { data: ex } = await supabaseAdmin().from("listing_private").select("lat_exact, lng_exact").eq("listing_id", id).maybeSingle();
      if (ex?.lat_exact != null && ex?.lng_exact != null) {
        update.lat = publicCoord(ex.lat_exact, p.location_precision);
        update.lng = publicCoord(ex.lng_exact, p.location_precision);
      }
    }
    // เปลี่ยนประเภททรัพย์ → ล้างช่องที่ประเภทใหม่ไม่ใช้
    const type = (update.property_type as PropertyType | undefined) ?? listing.property_type;
    for (const f of ["usable_area_sqm", "land_area_sqw", "bedrooms", "bathrooms", "floors", "floor_number", "parking", "year_built", "furnished", "foreign_quota", "facing_deg"] as const) {
      if (!hasField(type, f)) update[f] = null;
    }
    const admin = supabaseAdmin();
    if (Object.keys(update).length) {
      const { data, error } = await admin.from("listings").update(update).eq("id", id).select("id");
      if (error || data?.length !== 1) throw error ?? new Error("update_failed");
    }
    const privClean = Object.fromEntries(Object.entries(priv).filter(([, v]) => v !== undefined));
    if (Object.keys(privClean).length) {
      const { error } = await admin.from("listing_private").upsert({ listing_id: id, ...privClean }, { onConflict: "listing_id" });
      if (error) throw error;
    }
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.update", entity: "listings", entityId: id, detail: { fields: Object.keys(p).slice(0, 20) } });
    touch();
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true, savedAt: new Date().toISOString() };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── ข้อเสนอ (ซื้อ/เช่า/อื่น ๆ) ─────────────────────────
export async function saveOffersAction(id: string, offersRaw: unknown): Promise<Result<{ flags: string[]; errors: { type: string; code: string }[] }>> {
  try {
    const { user, listing, actor } = await need(id);
    if (actor === "owner" && !ownerCanEdit(listing.status)) return { ok: false, code: "err_listing_locked" };
    const parsed = offersSchema.safeParse(offersRaw);
    if (!parsed.success) return { ok: false, code: "err_listing_invalid" };
    const legal = await loadLegal(true);
    const flagsOn = await (await import("@/lib/flags/server")).loadFlags({ fresh: true });
    const offers = parsed.data as OfferInput[];

    const checked = checkOffers(offers, legal);
    if (checked.errors.length) return { ok: false, code: "err_offer_invalid", problems: checked.errors.map((e) => `${e.type}:${e.code}`) };
    if (offers.some((o) => o.offer_type === "rent_short") && !flagsOn.short_stay) return { ok: false, code: "err_feature_off" };

    const admin = supabaseAdmin();
    const { data: existing } = await admin.from("listing_offers").select("*").eq("listing_id", id);
    const byType = new Map((existing ?? []).map((o) => [o.offer_type as OfferType, o]));

    for (const o of offers) {
      const prev = byType.get(o.offer_type);
      const unit = o.offer_type === "rent_short" ? (o.price_unit ?? "week") : OFFER_UNIT[o.offer_type];
      const row: Record<string, unknown> = {
        listing_id: id, offer_type: o.offer_type, price_thb: o.price_thb, price_unit: unit, negotiable: o.negotiable ?? false,
        deposit_months: o.offer_type === "rent" ? (o.deposit_months ?? null) : null,
        advance_months: o.offer_type === "rent" ? (o.advance_months ?? null) : null,
        min_term_months: o.offer_type === "rent" || o.offer_type === "rent_to_own" ? (o.min_term_months ?? null) : null,
        min_term_days: o.offer_type === "rent_short" ? (o.min_term_days ?? null) : null,
        lease_years: o.offer_type === "leasehold" ? (o.lease_years ?? null) : null,
        details: Object.fromEntries(Object.entries(o.details ?? {}).filter(([, v]) => v !== null && v !== undefined)),
        active: o.active ?? true,
        legal_flags: checkOffers([o], legal).flags,
      };
      if (o.offer_type === "rent_short") {
        row.license_kind = o.license_kind ?? null;
        row.license_no = o.license_no ?? null;
        // ไม่เชื่อค่าจากผู้ใช้: ใบอนุญาตใหม่/ที่แก้แล้ว = "รอตรวจ" เสมอ; ที่ไม่เปลี่ยน คงสถานะเดิม (ผ่านแล้วยังผ่าน)
        const same = prev && prev.license_no === row.license_no && prev.license_kind === row.license_kind;
        if (same) {
          row.license_status = prev.license_status;
        } else {
          row.license_status = "pending";
          row.license_checked_by = null;
          row.license_checked_at = null;
        }
      }
      const { error } = await admin.from("listing_offers").upsert(row, { onConflict: "listing_id,offer_type" });
      if (error) throw error;
    }
    // ข้อเสนอที่ผู้ใช้เอาออก → ลบ
    const keep = new Set(offers.map((o) => o.offer_type));
    const drop = [...byType.keys()].filter((t) => !keep.has(t));
    if (drop.length) {
      const { error } = await admin.from("listing_offers").delete().eq("listing_id", id).in("offer_type", drop);
      if (error) throw error;
    }
    const { error: fe } = await admin.from("listings").update({ legal_flags: checked.flags }).eq("id", id);
    if (fe) throw fe;
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.offers", entity: "listing_offers", entityId: id, detail: { types: offers.map((o) => o.offer_type) } });
    touch();
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true, flags: checked.flags, errors: [] };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── รูป / สื่อ ─────────────────────────
export async function setCoverAction(id: string, mediaId: string): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (!UUID_RE.test(mediaId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: m } = await admin.from("listing_media").select("id, kind").eq("id", mediaId).eq("listing_id", id).maybeSingle();
    if (!m || m.kind !== "image") return { ok: false, code: "err_unknown" };
    await admin.from("listing_media").update({ is_cover: false }).eq("listing_id", id).eq("is_cover", true);
    const { data, error } = await admin.from("listing_media").update({ is_cover: true, sort_order: -1 }).eq("id", mediaId).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("cover_failed");
    await renumber(id);
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.media_cover", entity: "listing_media", entityId: mediaId });
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

async function renumber(listingId: string) {
  const admin = supabaseAdmin();
  const { data } = await admin.from("listing_media").select("id").eq("listing_id", listingId).order("sort_order").order("created_at");
  for (const [i, m] of (data ?? []).entries()) await admin.from("listing_media").update({ sort_order: i }).eq("id", m.id);
}

export async function reorderMediaAction(id: string, orderedIds: string[]): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (!Array.isArray(orderedIds) || orderedIds.length > 60 || !orderedIds.every((x) => UUID_RE.test(x))) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data } = await admin.from("listing_media").select("id").eq("listing_id", id);
    const have = new Set((data ?? []).map((m) => m.id));
    if (orderedIds.length !== have.size || !orderedIds.every((x) => have.has(x))) return { ok: false, code: "err_unknown" };
    for (const [i, mid] of orderedIds.entries()) {
      const { error } = await admin.from("listing_media").update({ sort_order: i }).eq("id", mid).eq("listing_id", id);
      if (error) throw error;
    }
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.media_order", entity: "listings", entityId: id });
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteMediaAction(id: string, mediaId: string): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (!UUID_RE.test(mediaId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: m } = await admin.from("listing_media").select("*").eq("id", mediaId).eq("listing_id", id).maybeSingle();
    if (!m) return { ok: false, code: "err_unknown" };
    const { data, error } = await admin.from("listing_media").delete().eq("id", mediaId).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("delete_failed");
    const paths = [m.storage_path, m.thumb_path].filter(Boolean) as string[];
    if (paths.length) await admin.storage.from(MEDIA_BUCKET).remove(paths);
    if (m.is_cover) {
      const { data: next } = await admin.from("listing_media").select("id").eq("listing_id", id).eq("kind", "image").order("sort_order").limit(1);
      if (next?.[0]) await admin.from("listing_media").update({ is_cover: true }).eq("id", next[0].id);
    }
    await renumber(id);
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.media_delete", entity: "listing_media", entityId: mediaId });
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const LINK_HOSTS: Record<"video" | "tour360", RegExp> = {
  video: /^(www\.)?(youtube\.com|youtu\.be|vimeo\.com|player\.vimeo\.com)$/i,
  tour360: /^(my\.matterport\.com|kuula\.co|www\.kuula\.co|momento360\.com|www\.momento360\.com|roundme\.com|app\.roundme\.com)$/i,
};

/** ลิงก์วิดีโอ/ทัวร์ 360° — รับเฉพาะผู้ให้บริการที่ฝังได้อย่างปลอดภัย (https เท่านั้น) */
export async function addLinkMediaAction(id: string, kind: "video" | "tour360", rawUrl: string): Promise<Result<{ mediaId: string }>> {
  try {
    const { user, listing, actor } = await need(id);
    if (kind !== "video" && kind !== "tour360") return { ok: false, code: "err_unknown" };
    let u: URL;
    try {
      u = new URL(String(rawUrl).trim());
    } catch {
      return { ok: false, code: "err_media_link" };
    }
    if (u.protocol !== "https:" || !LINK_HOSTS[kind].test(u.hostname) || u.href.length > 500) return { ok: false, code: "err_media_link" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", id).eq("kind", kind);
    if ((count ?? 0) >= 3) return { ok: false, code: "err_media_limit" };
    const { count: total } = await admin.from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", id);
    const { data, error } = await admin.from("listing_media").insert({ listing_id: id, kind, url: u.href, sort_order: (total ?? 0) }).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("insert_failed");
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.media_link", entity: "listing_media", entityId: data[0].id, detail: { kind, host: u.hostname } });
    revalidatePath(`/p/${listing.slug}`);
    return { ok: true, mediaId: data[0].id };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── สถานะ ─────────────────────────
async function currentProblems(id: string) {
  const bundle = await supabaseAdmin().from("listings").select("*").eq("id", id).single();
  const offers = await supabaseAdmin().from("listing_offers").select("*").eq("listing_id", id).eq("active", true);
  const media = await supabaseAdmin().from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", id).eq("kind", "image");
  const l = bundle.data!;
  return submitProblems({
    listing: l,
    activeOffers: (offers.data ?? []).map((o) => ({ ...o, price_thb: Number(o.price_thb), details: o.details ?? {} })) as OfferInput[],
    imageCount: media.count ?? 0,
    legal: await loadLegal(true),
  });
}

export async function transitionListingAction(id: string, to: string, note?: string): Promise<Result<{ status: ListingStatus }>> {
  try {
    const { user, listing, actor } = await need(id);
    const target = to as ListingStatus;
    if (!canTransition(actor, listing.status, target)) return { ok: false, code: "err_listing_transition" };
    if (actor === "owner") {
      const perm = await listingPermission(user);
      if (!perm.ok && (target === "pending_review" || target === "published")) return perm;
    }
    // ส่งตรวจ/เผยแพร่ ต้องข้อมูลครบเสมอ
    if (target === "pending_review" || target === "published") {
      const problems = await currentProblems(id);
      if (problems.length) return { ok: false, code: "err_listing_incomplete", problems };
    }
    // ทรัพย์ที่เปิดเช่าระยะสั้น: เผยแพร่ได้ แต่ข้อเสนอนั้นจะมองไม่เห็นสาธารณะจนกว่าทีมงานตรวจใบอนุญาตผ่าน (RLS)
    const update: Record<string, unknown> = { status: target };
    const now = new Date().toISOString();
    if (target === "pending_review") { update.submitted_at = now; update.review_note = null; }
    if (target === "published") { update.published_at = listing.published_at ?? now; update.last_confirmed_at = now; update.reviewed_by = user.id; update.reviewed_at = now; update.review_note = null; }
    if (target === "rejected") {
      const n = String(note ?? "").trim();
      if (n.length < 5) return { ok: false, code: "err_review_note" };
      if (/[<>]/.test(n)) return { ok: false, code: "err_listing_invalid" };
      update.review_note = n.slice(0, 500); update.reviewed_by = user.id; update.reviewed_at = now;
    }
    const { data, error } = await supabaseAdmin().from("listings").update(update).eq("id", id).eq("status", listing.status).select("id");
    if (error) throw error;
    if (data?.length !== 1) return { ok: false, code: "err_listing_transition" }; // สถานะเปลี่ยนไปแล้วระหว่างนั้น
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.status", entity: "listings", entityId: id, detail: { from: listing.status, to: target } });
    if (target === "pending_review") { await trackEvent("listing_submitted", listing.owner_id ?? user.id); await screenAfterSubmit(id); }
    if (target === "published") await trackEvent("listing_published", listing.owner_id ?? user.id);
    await enqueueTakraSync(id);
    touch();
    revalidatePath(`/p/${listing.slug}`);
    revalidatePath("/admin/listings");
    return { ok: true, status: target };
  } catch (e) {
    return fail(e);
  }
}

export async function confirmAvailableAction(id: string): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (listing.status !== "published" && listing.status !== "reserved") return { ok: false, code: "err_listing_transition" };
    const { data, error } = await supabaseAdmin().from("listings").update({ last_confirmed_at: new Date().toISOString() }).eq("id", id).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("confirm_failed");
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.confirm", entity: "listings", entityId: id });
    touch();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteListingAction(id: string): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (listing.deleted_at) return { ok: true };
    if (!canSoftDelete(actor, listing.status)) return { ok: false, code: "err_listing_delete_live" };
    const { data, error } = await supabaseAdmin().from("listings").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("delete_failed");
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.delete", entity: "listings", entityId: id, detail: { status: listing.status } });
    touch();
    revalidatePath(`/p/${listing.slug}`);
    revalidatePath("/admin/listings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function restoreListingAction(id: string): Promise<Result> {
  try {
    const { user, listing, actor } = await need(id);
    if (!listing.deleted_at) return { ok: true };
    const ageDays = (Date.now() - new Date(listing.deleted_at).getTime()) / 86_400_000;
    if (ageDays > SOFT_DELETE_RETENTION_DAYS && actor !== "staff") return { ok: false, code: "err_listing_restore_expired" };
    // กู้คืนแล้วกลับเป็นร่าง (ต้องส่งตรวจใหม่) ยกเว้นทีมงานที่กู้ตามสถานะเดิมได้
    const update: Record<string, unknown> = { deleted_at: null };
    if (actor !== "staff" && listing.status !== "draft") update.status = "draft";
    const { data, error } = await supabaseAdmin().from("listings").update(update).eq("id", id).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("restore_failed");
    await audit({ by: user.id, role: actor === "staff" ? "admin" : "owner", action: "listing.restore", entity: "listings", entityId: id });
    touch();
    revalidatePath("/admin/listings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ลบถาวร (แอดมิน/ทีมงานเท่านั้น) — ลบไฟล์รูปด้วย */
export async function purgeListingAction(id: string): Promise<Result> {
  try {
    const { user, actor } = await need(id);
    if (actor !== "staff" || !(await isStaffUser(user.id))) return { ok: false, code: "err_not_admin" };
    const admin = supabaseAdmin();
    const { data: media } = await admin.from("listing_media").select("storage_path, thumb_path").eq("listing_id", id);
    const paths = (media ?? []).flatMap((m) => [m.storage_path, m.thumb_path]).filter(Boolean) as string[];
    const { data, error } = await admin.from("listings").delete().eq("id", id).select("id");
    if (error || data?.length !== 1) throw error ?? new Error("purge_failed");
    if (paths.length) await admin.storage.from(MEDIA_BUCKET).remove(paths);
    await audit({ by: user.id, role: "admin", action: "listing.purge", entity: "listings", entityId: id });
    touch();
    revalidatePath("/admin/listings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ทีมงานตรวจใบอนุญาตเช่าระยะสั้น — "ผ่าน" ได้เฉพาะทีมงาน และบันทึกผู้ตรวจ+เวลา */
export async function verifyLicenseAction(listingId: string, ok: boolean): Promise<Result> {
  try {
    const { user, listing, actor } = await need(listingId);
    if (actor !== "staff") return { ok: false, code: "err_not_admin" };
    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin()
      .from("listing_offers")
      .update({ license_status: ok ? "verified" : "rejected", license_checked_by: user.id, license_checked_at: now })
      .eq("listing_id", listingId).eq("offer_type", "rent_short").select("id");
    if (error || data?.length !== 1) throw error ?? new Error("license_failed");
    await audit({ by: user.id, role: "admin", action: "listing.license_check", entity: "listing_offers", entityId: listingId, detail: { result: ok ? "verified" : "rejected" } });
    revalidatePath(`/p/${listing.slug}`);
    revalidatePath("/admin/listings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── รายการโปรด / การ์ดสาธารณะ ─────────────────────────
export async function toggleFavoriteAction(listingId: string, on: boolean): Promise<Result<{ on: boolean }>> {
  try {
    const user = await needUser();
    if (!UUID_RE.test(listingId)) return { ok: false, code: "err_unknown" };
    const sb = await supabaseServer(); // ผ่าน RLS: บันทึกได้เฉพาะของตัวเอง และเฉพาะประกาศที่เผยแพร่แล้ว
    if (on) {
      const { error } = await sb.from("favorites").upsert({ user_id: user.id, listing_id: listingId }, { onConflict: "user_id,listing_id", ignoreDuplicates: true });
      if (error) return { ok: false, code: "err_favorite" };
    } else {
      const { error } = await sb.from("favorites").delete().eq("user_id", user.id).eq("listing_id", listingId);
      if (error) return { ok: false, code: "err_favorite" };
    }
    if (on) await trackEvent("favorite_added", user.id);
    revalidatePath("/saved");
    return { ok: true, on };
  } catch (e) {
    return fail(e);
  }
}

export async function getCardsAction(ids: string[]): Promise<{ cards: CardData[]; lang: "th" | "en" }> {
  const lang = await getLang();
  const user = await getUser();
  const cards = await attachMatch(await getCardsByIds(Array.isArray(ids) ? ids.slice(0, 40) : [], await getUiLang()), user?.id ?? null);
  return { cards, lang };
}
