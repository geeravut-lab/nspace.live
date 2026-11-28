"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { trackEvent } from "@/lib/analytics/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { scamFlag } from "@/lib/chat/scam";
import { cleanText, contactableListing, fail, isUuid, LEAD_STAGES, needStaff, needUser, notify, upsertLead, type LeadStage, type Result } from "@/lib/engage/server";

const OFFER_TYPES = ["sale", "rent", "leasehold", "rent_to_own", "down_transfer"] as const;

// ───────────────────────── แชต ─────────────────────────
export async function startChatAction(listingId: string, body: string): Promise<Result<{ conversationId: string }>> {
  try {
    const user = await needUser();
    const l = await contactableListing(listingId);
    if (l.owner_id === user.id) return { ok: false, code: "err_self_action" };
    const text = cleanText(body, 2000);
    if (!text) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    let { data: conv } = await admin.from("conversations").select("id").eq("listing_id", l.id).eq("buyer_id", user.id).maybeSingle();
    if (!conv) {
      const ins = await admin.from("conversations").insert({ listing_id: l.id, buyer_id: user.id, owner_id: l.owner_id }).select("id");
      if (ins.error && ins.error.code !== "23505") throw ins.error;
      conv = ins.data?.[0] ?? (await admin.from("conversations").select("id").eq("listing_id", l.id).eq("buyer_id", user.id).maybeSingle()).data;
    }
    if (!conv) throw new Error("conversation_failed");
    const sent = await sendInto(conv.id, user.id, l.owner_id, text, l.slug);
    if (!sent.ok) return sent;
    await upsertLead(l.id, l.owner_id, user.id, "chat", "new");
    await audit({ by: user.id, role: "customer", action: "listing.chat_start", entity: "conversations", entityId: conv.id, detail: { listing: l.id } });
    await trackEvent("chat_started", user.id);
    revalidatePath("/messages");
    return { ok: true, conversationId: conv.id };
  } catch (e) {
    return fail(e);
  }
}

async function sendInto(conversationId: string, senderId: string, recipientId: string, text: string, slug: string): Promise<Result> {
  const admin = supabaseAdmin();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", conversationId).eq("sender_id", senderId).gte("created_at", since);
  if ((count ?? 0) >= 30) return { ok: false, code: "err_rate_limited" };
  const ins = await admin.from("messages").insert({ conversation_id: conversationId, sender_id: senderId, body: text, flagged: scamFlag(text) }).select("id");
  if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("message_failed");
  await admin.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId).select("id");
  await notify(recipientId, "chat_message", `/messages/${conversationId}`, { slug });
  return { ok: true };
}

export async function sendMessageAction(conversationId: string, body: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(conversationId)) return { ok: false, code: "err_unknown" };
    const text = cleanText(body, 2000);
    if (!text) return { ok: false, code: "err_message_invalid" };
    const { data: conv } = await supabaseAdmin().from("conversations").select("id, buyer_id, owner_id, listing_id").eq("id", conversationId).maybeSingle();
    if (!conv || (conv.buyer_id !== user.id && conv.owner_id !== user.id)) return { ok: false, code: "err_unknown" };
    const r = await sendInto(conv.id, user.id, user.id === conv.buyer_id ? conv.owner_id : conv.buyer_id, text, conv.listing_id);
    if (r.ok) {
      if (user.id === conv.owner_id) await upsertLead(conv.listing_id, conv.owner_id, conv.buyer_id, "chat", "contacted");
      revalidatePath(`/messages/${conv.id}`);
    }
    return r;
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── นัดชม ─────────────────────────
export async function requestViewingAction(input: { listingId: string; kind: string; startsAt: string; note?: string }): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    const l = await contactableListing(input.listingId);
    if (l.owner_id === user.id) return { ok: false, code: "err_self_action" };
    if (input.kind !== "onsite" && input.kind !== "video") return { ok: false, code: "err_unknown" };
    const at = new Date(input.startsAt);
    const ms = at.getTime() - Date.now();
    if (!Number.isFinite(ms) || ms < 3600_000 || ms > 60 * 86_400_000) return { ok: false, code: "err_viewing_time" };
    const note = input.note ? cleanText(input.note, 300) : null;
    if (input.note && !note) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("viewings").select("id", { count: "exact", head: true }).eq("listing_id", l.id).eq("requester_id", user.id).in("status", ["requested", "confirmed"]);
    if ((count ?? 0) > 0) return { ok: false, code: "err_viewing_exists" };
    const ins = await admin.from("viewings").insert({ listing_id: l.id, requester_id: user.id, owner_id: l.owner_id, kind: input.kind, starts_at: at.toISOString(), note }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("viewing_failed");
    await upsertLead(l.id, l.owner_id, user.id, "viewing", "viewing");
    await notify(l.owner_id, "viewing_requested", "/viewings", { slug: l.slug });
    await audit({ by: user.id, role: "customer", action: "viewing.request", entity: "viewings", entityId: ins.data[0].id, detail: { listing: l.id, kind: input.kind } });
    await trackEvent("viewing_requested", user.id);
    revalidatePath("/viewings");
    return { ok: true, id: ins.data[0].id };
  } catch (e) {
    return fail(e);
  }
}

export async function respondViewingAction(id: string, decision: "confirmed" | "declined", videoUrl?: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || (decision !== "confirmed" && decision !== "declined")) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("viewings").select("*").eq("id", id).maybeSingle();
    if (!v || v.owner_id !== user.id) return { ok: false, code: "err_unknown" };
    if (v.status !== "requested") return { ok: false, code: "err_viewing_state" };
    let url: string | null = null;
    if (decision === "confirmed" && v.kind === "video") {
      url = (videoUrl ?? "").trim();
      if (!/^https:\/\/[^\s<>]{4,280}$/.test(url)) return { ok: false, code: "err_viewing_video_url" };
    }
    const up = await admin.from("viewings").update({ status: decision, video_url: url }).eq("id", id).eq("status", "requested").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("viewing_update_failed");
    await notify(v.requester_id, decision === "confirmed" ? "viewing_confirmed" : "viewing_declined", "/viewings", { listing: v.listing_id });
    await audit({ by: user.id, role: "owner", action: `viewing.${decision}`, entity: "viewings", entityId: id });
    revalidatePath("/viewings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function cancelViewingAction(id: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("viewings").select("*").eq("id", id).maybeSingle();
    if (!v || (v.owner_id !== user.id && v.requester_id !== user.id)) return { ok: false, code: "err_unknown" };
    if (!["requested", "confirmed"].includes(v.status) || new Date(v.starts_at).getTime() < Date.now()) return { ok: false, code: "err_viewing_state" };
    const up = await admin.from("viewings").update({ status: "cancelled" }).eq("id", id).in("status", ["requested", "confirmed"]).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("viewing_update_failed");
    await notify(user.id === v.owner_id ? v.requester_id : v.owner_id, "viewing_cancelled", "/viewings", { listing: v.listing_id });
    await audit({ by: user.id, action: "viewing.cancel", entity: "viewings", entityId: id });
    revalidatePath("/viewings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** เจ้าของปิดงานนัดชมหลังถึงเวลา: เสร็จสิ้น (เปิดให้ผู้ชมรีวิวได้) หรือผู้ชมไม่มา */
export async function closeViewingAction(id: string, outcome: "completed" | "no_show"): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || (outcome !== "completed" && outcome !== "no_show")) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("viewings").select("*").eq("id", id).maybeSingle();
    if (!v || v.owner_id !== user.id) return { ok: false, code: "err_unknown" };
    if (v.status !== "confirmed" || new Date(v.starts_at).getTime() > Date.now()) return { ok: false, code: "err_viewing_state" };
    const up = await admin.from("viewings").update({ status: outcome }).eq("id", id).eq("status", "confirmed").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("viewing_update_failed");
    if (outcome === "completed") await notify(v.requester_id, "review_invite", `/p/${(await admin.from("listings").select("slug").eq("id", v.listing_id).maybeSingle()).data?.slug ?? ""}`, { viewing: id });
    await audit({ by: user.id, role: "owner", action: `viewing.${outcome}`, entity: "viewings", entityId: id });
    revalidatePath("/viewings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── ข้อเสนอราคา ─────────────────────────
export async function submitOfferAction(input: { listingId: string; offerType: string; amount: number; message?: string }): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    const l = await contactableListing(input.listingId);
    if (l.owner_id === user.id) return { ok: false, code: "err_self_action" };
    if (!(OFFER_TYPES as readonly string[]).includes(input.offerType)) return { ok: false, code: "err_unknown" };
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e11) return { ok: false, code: "err_offer_amount" };
    const message = input.message ? cleanText(input.message, 500) : null;
    if (input.message && !message) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: lo } = await admin.from("listing_offers").select("price_thb").eq("listing_id", l.id).eq("offer_type", input.offerType).eq("active", true).maybeSingle();
    if (!lo) return { ok: false, code: "err_offer_type" };
    if (amount > Number(lo.price_thb) * 5 || amount < Number(lo.price_thb) * 0.1) return { ok: false, code: "err_offer_amount" };
    const { count } = await admin.from("price_offers").select("id", { count: "exact", head: true }).eq("listing_id", l.id).eq("buyer_id", user.id).in("status", ["submitted", "countered"]);
    if ((count ?? 0) > 0) return { ok: false, code: "err_offer_exists" };
    const ins = await admin.from("price_offers").insert({ listing_id: l.id, buyer_id: user.id, owner_id: l.owner_id, offer_type: input.offerType, amount_thb: amount, message }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("offer_failed");
    await upsertLead(l.id, l.owner_id, user.id, "offer", "offer");
    await notify(l.owner_id, "offer_received", "/owner/leads", { slug: l.slug });
    await audit({ by: user.id, role: "customer", action: "offer.submit", entity: "price_offers", entityId: ins.data[0].id, detail: { listing: l.id, type: input.offerType, amount } });
    await trackEvent("offer_made", user.id);
    revalidatePath("/offers");
    return { ok: true, id: ins.data[0].id };
  } catch (e) {
    return fail(e);
  }
}

export async function respondOfferAction(id: string, decision: "accepted" | "rejected" | "countered", counter?: number): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || !["accepted", "rejected", "countered"].includes(decision)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: o } = await admin.from("price_offers").select("*").eq("id", id).maybeSingle();
    if (!o || o.owner_id !== user.id) return { ok: false, code: "err_unknown" };
    if (o.status !== "submitted") return { ok: false, code: "err_offer_state" };
    let counterThb: number | null = null;
    if (decision === "countered") {
      counterThb = Number(counter);
      if (!Number.isFinite(counterThb) || counterThb <= 0 || counterThb >= 1e11) return { ok: false, code: "err_offer_amount" };
    }
    const up = await admin.from("price_offers").update({ status: decision, counter_thb: counterThb, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "submitted").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("offer_update_failed");
    await notify(o.buyer_id, `offer_${decision}`, "/offers", { listing: o.listing_id });
    await audit({ by: user.id, role: "owner", action: `offer.${decision}`, entity: "price_offers", entityId: id });
    revalidatePath("/offers");
    revalidatePath("/owner/leads");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** ผู้ซื้อตอบรับราคาที่เจ้าของเสนอกลับ หรือถอนข้อเสนอ */
export async function buyerOfferAction(id: string, action: "accept_counter" | "withdraw"): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || !["accept_counter", "withdraw"].includes(action)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: o } = await admin.from("price_offers").select("*").eq("id", id).maybeSingle();
    if (!o || o.buyer_id !== user.id) return { ok: false, code: "err_unknown" };
    const from = action === "accept_counter" ? ["countered"] : ["submitted", "countered"];
    if (!from.includes(o.status)) return { ok: false, code: "err_offer_state" };
    const next = action === "accept_counter" ? "accepted" : "withdrawn";
    const patch: Record<string, unknown> = { status: next, decided_at: new Date().toISOString() };
    if (action === "accept_counter") patch.amount_thb = o.counter_thb;
    if (action === "accept_counter") patch.counter_thb = null;
    const up = await admin.from("price_offers").update(patch).eq("id", id).in("status", from).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("offer_update_failed");
    await notify(o.owner_id, `offer_${next}`, "/owner/leads", { listing: o.listing_id });
    await audit({ by: user.id, role: "customer", action: `offer.${next}`, entity: "price_offers", entityId: id });
    revalidatePath("/offers");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── ลีด ─────────────────────────
export async function updateLeadAction(id: string, stage: string, note?: string): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || !(LEAD_STAGES as readonly string[]).includes(stage)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 500) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    const up = await supabaseAdmin().from("leads").update({ stage: stage as LeadStage, note: n }).eq("id", id).eq("owner_id", user.id).select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_unknown" };
    await audit({ by: user.id, role: "owner", action: "listing.lead_stage", entity: "leads", entityId: id, detail: { stage } });
    revalidatePath("/owner/leads");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── รายงานประกาศ ─────────────────────────
const REPORT_REASONS = ["fraud", "wrong_info", "already_sold", "duplicate", "inappropriate", "other"] as const;
export async function reportListingAction(input: { listingId: string; reason: string; detail?: string }): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(input.listingId) || !(REPORT_REASONS as readonly string[]).includes(input.reason)) return { ok: false, code: "err_unknown" };
    const detail = input.detail ? cleanText(input.detail, 500) : null;
    if (input.detail && !detail) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("id, owner_id, status, deleted_at").eq("id", input.listingId).maybeSingle();
    if (!l || l.deleted_at || !["published", "reserved", "sold", "rented"].includes(l.status)) return { ok: false, code: "err_listing_notfound" };
    if (l.owner_id === user.id) return { ok: false, code: "err_self_action" };
    const ins = await admin.from("listing_reports").insert({ listing_id: l.id, reporter_id: user.id, reason: input.reason, detail }).select("id");
    if (ins.error?.code === "23505") return { ok: false, code: "err_report_exists" };
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("report_failed");
    await audit({ by: user.id, role: "customer", action: "listing.report", entity: "listing_reports", entityId: ins.data[0].id, detail: { listing: l.id, reason: input.reason } });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resolveReportAction(id: string, outcome: "actioned" | "dismissed", note?: string, unpublish?: boolean): Promise<Result> {
  try {
    const user = await needStaff();
    if (!isUuid(id) || !["actioned", "dismissed"].includes(outcome)) return { ok: false, code: "err_unknown" };
    const n = note ? cleanText(note, 500) : null;
    if (note && !n) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: r } = await admin.from("listing_reports").select("id, listing_id, reporter_id, status").eq("id", id).maybeSingle();
    if (!r || r.status !== "open") return { ok: false, code: "err_unknown" };
    const up = await admin.from("listing_reports").update({ status: outcome, reviewed_by: user.id, reviewed_at: new Date().toISOString(), resolution_note: n }).eq("id", id).eq("status", "open").select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("report_update_failed");
    if (outcome === "actioned" && unpublish) {
      const u = await admin.from("listings").update({ status: "archived" }).eq("id", r.listing_id).in("status", ["published", "reserved"]).select("id");
      if (u.error) throw u.error;
    }
    await notify(r.reporter_id, "report_resolved", null, { outcome });
    await audit({ by: user.id, role: "staff", action: "listing.report_resolve", entity: "listing_reports", entityId: id, detail: { outcome, unpublish: Boolean(unpublish) } });
    revalidatePath("/admin/trust");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── รีวิว (หลังนัดชมที่เสร็จสิ้น) ─────────────────────────
export async function submitReviewAction(input: { viewingId: string; rating: number; comment?: string }): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(input.viewingId)) return { ok: false, code: "err_unknown" };
    const rating = Math.trunc(Number(input.rating));
    if (!(rating >= 1 && rating <= 5)) return { ok: false, code: "err_review_rating" };
    const comment = input.comment ? cleanText(input.comment, 500) : null;
    if (input.comment && !comment) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { data: v } = await admin.from("viewings").select("id, listing_id, requester_id, owner_id, status").eq("id", input.viewingId).maybeSingle();
    if (!v || v.requester_id !== user.id) return { ok: false, code: "err_unknown" };
    if (v.status !== "completed") return { ok: false, code: "err_review_not_allowed" };
    const ins = await admin.from("listing_reviews").insert({ listing_id: v.listing_id, reviewer_id: user.id, viewing_id: v.id, rating, comment }).select("id");
    if (ins.error?.code === "23505") return { ok: false, code: "err_review_exists" };
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("review_failed");
    await notify(v.owner_id, "review_received", null, { listing: v.listing_id, rating });
    await audit({ by: user.id, role: "customer", action: "listing.review", entity: "listing_reviews", entityId: ins.data[0].id, detail: { listing: v.listing_id, rating } });
    await trackEvent("review_posted", user.id);
    revalidatePath("/viewings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function hideReviewAction(id: string): Promise<Result> {
  try {
    const user = await needStaff();
    if (!isUuid(id)) return { ok: false, code: "err_unknown" };
    const up = await supabaseAdmin().from("listing_reviews").update({ status: "hidden" }).eq("id", id).select("id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("review_update_failed");
    await audit({ by: user.id, role: "staff", action: "listing.review_hide", entity: "listing_reviews", entityId: id });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── แจ้งเตือน / สถิติ ─────────────────────────
export async function markNotificationsReadAction(ids?: string[]): Promise<Result> {
  try {
    const user = await needUser();
    let q = supabaseAdmin().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
    if (ids) q = q.in("id", ids.filter(isUuid).slice(0, 100));
    const { error } = await q;
    if (error) throw error;
    revalidatePath("/notifications");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** นับการเข้าชมหน้าทรัพย์ (ไม่นับเจ้าของ) — เรียกจาก client ครั้งเดียวต่อทรัพย์ต่อวันต่อเบราว์เซอร์ */
export async function recordViewAction(listingId: string): Promise<void> {
  try {
    if (!isUuid(listingId)) return;
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("owner_id, status, deleted_at").eq("id", listingId).maybeSingle();
    if (!l || l.deleted_at || !["published", "reserved"].includes(l.status)) return;
    const { getUser } = await import("@/lib/auth/server");
    const user = await getUser();
    if (user?.id === l.owner_id) return;
    await admin.rpc("bump_listing_view", { p_listing: listingId });
  } catch {
    /* นับพลาดต้องไม่กระทบหน้า */
  }
}
