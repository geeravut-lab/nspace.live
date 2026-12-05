"use server";

import { revalidatePath } from "next/cache";
import { isAdminUser, requireAdmin } from "@/lib/auth/server";
import { isStaffUser } from "@/lib/listings/server";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needStaff, needUser, type Result } from "@/lib/engage/server";
import { assertFeature } from "@/lib/flags/server";
import { notifyUser } from "@/lib/notify/server";
import { validSignerName } from "@/lib/contracts";
import { createPayment } from "@/lib/pay/server";
import { buildEvidence, loadDealSettings } from "@/lib/deals/server";
import {
  canMoveDeal, COMMISSION_TEMPLATE, commissionAmount, commissionHash, dealKindsOf, invoiceFor, kindFitsDeal, tailUntil,
  validateCommission, validCompletedOn, validDealPrice, type CommissionKind, type DealKind,
} from "@/lib/deals/rules";

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

async function ownListing(user: { id: string }, listingId: unknown) {
  if (!isUuid(listingId)) throw new Error("err_listing_notfound");
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("id, owner_id, status, deleted_at").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== user.id || l.deleted_at) throw new Error("err_listing_notfound");
  const { data: offers } = await admin.from("listing_offers").select("offer_type").eq("listing_id", l.id).eq("active", true);
  return { listing: l, kinds: dealKindsOf((offers ?? []).map((o) => o.offer_type as string)) };
}
async function loadDeal(id: unknown) {
  if (!isUuid(id)) throw new Error("err_unknown");
  const { data } = await supabaseAdmin().from("deals").select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("err_unknown");
  return data;
}
const ACTIVE = ["open", "review", "invoiced"];

// ───────────────────────── ข้อเสนอค่านายหน้าต่อประกาศ ─────────────────────────
/** เจ้าของตั้ง/แก้ข้อเสนอค่านายหน้า + เซ็นรับ (พิมพ์ชื่อ + แฮช) — มีผลกับดีลที่เปิดหลังจากนี้ ดีลเดิมใช้ข้อตกลง ณ วันเปิด */
export async function saveCommissionAction(input: { listingId: string; kind: string; value: number; tailDays: number; signerName: string }): Promise<Result> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    const { listing, kinds } = await ownListing(user, input.listingId);
    const s = await loadDealSettings();
    const bad = validateCommission(input, kinds, s);
    if (bad) return { ok: false, code: bad };
    if (!validSignerName(input.signerName)) return { ok: false, code: "err_signer_name" };
    const value = Math.round(Number(input.value) * 100) / 100;
    const hash = commissionHash({ listingId: listing.id, ownerId: user.id, kind: input.kind, value, tailDays: input.tailDays, template: COMMISSION_TEMPLATE });
    const up = await supabaseAdmin().from("listing_commissions").upsert({
      listing_id: listing.id, owner_id: user.id, kind: input.kind, value, tail_days: input.tailDays, status: "active",
      terms_hash: hash, signed_name: input.signerName.trim(), signed_at: new Date().toISOString(),
    }, { onConflict: "listing_id" }).select("listing_id");
    if (up.error || up.data?.length !== 1) throw up.error ?? new Error("commission_failed");
    await audit({ by: user.id, role: "owner", action: "deal.commission_sign", entity: "listing_commissions", entityId: listing.id, detail: { kind: input.kind, value, tail: input.tailDays } });
    revalidatePath(`/owner/${listing.id}/edit`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function withdrawCommissionAction(listingId: string): Promise<Result> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    const { listing } = await ownListing(user, listingId);
    const admin = supabaseAdmin();
    const { count } = await admin.from("deals").select("id", { count: "exact", head: true }).eq("listing_id", listing.id).in("status", ACTIVE);
    if ((count ?? 0) > 0) return { ok: false, code: "err_deal_active" };
    const up = await admin.from("listing_commissions").update({ status: "withdrawn" }).eq("listing_id", listing.id).eq("owner_id", user.id).eq("status", "active").select("listing_id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_unknown" };
    await audit({ by: user.id, role: "owner", action: "deal.commission_withdraw", entity: "listing_commissions", entityId: listing.id });
    revalidatePath(`/owner/${listing.id}/edit`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── เปิด/ปิดดีล ─────────────────────────
/** เจ้าของเปิดดีลจากลีด — ต้องมีข้อตกลงค่านายหน้าที่เซ็นแล้ว; เก็บ snapshot ข้อตกลง + หลักฐานการชี้ช่อง */
export async function openDealAction(input: { leadId: string; kind: string }): Promise<Result<{ id: string }>> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    if (!isUuid(input.leadId) || (input.kind !== "sale" && input.kind !== "rent")) return { ok: false, code: "err_unknown" };
    const dealKind = input.kind as DealKind;
    const admin = supabaseAdmin();
    const { data: lead } = await admin.from("leads").select("id, listing_id, owner_id, buyer_id, created_at").eq("id", input.leadId).maybeSingle();
    if (!lead || lead.owner_id !== user.id) return { ok: false, code: "err_unknown" };
    const { kinds } = await ownListing(user, lead.listing_id);
    if (!kinds.includes(dealKind)) return { ok: false, code: "err_deal_kind" };
    const { data: c } = await admin.from("listing_commissions").select("kind, value, tail_days, terms_hash, status").eq("listing_id", lead.listing_id).maybeSingle();
    if (!c || c.status !== "active") return { ok: false, code: "err_commission_missing" };
    if (!kindFitsDeal(c.kind as CommissionKind, dealKind)) return { ok: false, code: "err_deal_kind" };
    const s = await loadDealSettings();
    const { data: prof } = await admin.from("profiles").select("roles").eq("id", user.id).maybeSingle();
    const roles = (prof?.roles ?? []) as string[];
    const share = roles.includes("agent") && !roles.includes("owner") ? s.agentPlatformSharePct : 100;
    const evidence = await buildEvidence(lead.listing_id, lead.buyer_id);
    const contactAt = String(lead.created_at);
    const ins = await admin.from("deals").insert({
      listing_id: lead.listing_id, lead_id: lead.id, owner_id: user.id, buyer_id: lead.buyer_id, kind: dealKind,
      terms_kind: c.kind, terms_value: c.value, terms_hash: c.terms_hash, tail_until: tailUntil(contactAt, c.tail_days),
      platform_share_pct: share, evidence,
    }).select("id");
    if (ins.error) {
      if (ins.error.code === "23505") return { ok: false, code: "err_deal_exists" };
      throw ins.error;
    }
    if (ins.data?.length !== 1) throw new Error("deal_failed");
    const id = ins.data[0].id as string;
    await admin.from("leads").update({ stage: "offer" }).eq("id", lead.id).in("stage", ["new", "contacted", "viewing"]).select("id");
    await notifyUser(lead.buyer_id, { kind: "deal_opened", href: `/deals/${id}`, dedupeKey: `do:${id}` });
    await audit({ by: user.id, role: "owner", action: "deal.open", entity: "deals", entityId: id, detail: { kind: dealKind } });
    revalidatePath("/deals"); revalidatePath("/owner/leads");
    return { ok: true, id };
  } catch (e) { return fail(e); }
}

/** เจ้าของส่งปิดดีล: ราคาจริง + วันที่โอน/เริ่มสัญญา + หลักฐานที่อัปโหลดแล้ว (อย่างน้อย 1 ไฟล์) → "รอตรวจ" โดยเจ้าหน้าที่ */
export async function submitClosingAction(input: { dealId: string; price: number; completedOn: string; note?: string }): Promise<Result> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    const d = await loadDeal(input.dealId);
    if (d.owner_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (d.status !== "open" || !canMoveDeal(d.status, "review")) return { ok: false, code: "err_deal_state" };
    if (!validDealPrice(Number(input.price))) return { ok: false, code: "err_deal_price" };
    if (!validCompletedOn(String(input.completedOn), today())) return { ok: false, code: "err_deal_date" };
    if ((d.evidence_paths ?? []).length < 1) return { ok: false, code: "err_deal_evidence" };
    const note = input.note ? cleanText(input.note, 500) : null;
    if (input.note && !note) return { ok: false, code: "err_message_invalid" };
    const up = await supabaseAdmin().from("deals").update({
      status: "review", deal_price_thb: Math.round(Number(input.price) * 100) / 100, completed_on: input.completedOn, closing_note: note,
      review_note: null,
    }).eq("id", d.id).eq("status", "open").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_deal_state" };
    await notifyUser(d.buyer_id, { kind: "deal_review_buyer", href: `/deals/${d.id}`, dedupeKey: `drb:${d.id}` });
    await audit({ by: user.id, role: "owner", action: "deal.submit_closing", entity: "deals", entityId: d.id });
    revalidatePath(`/deals/${d.id}`); revalidatePath("/admin/deals");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ผู้ซื้อ/ผู้เช่ายืนยันว่าดีลเกิดขึ้นจริง (หลักฐานประกอบให้เจ้าหน้าที่ — ไม่ใช่เงื่อนไขบังคับ) */
export async function confirmDealAction(dealId: string): Promise<Result> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    const d = await loadDeal(dealId);
    if (d.buyer_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (!["open", "review"].includes(d.status)) return { ok: false, code: "err_deal_state" };
    const up = await supabaseAdmin().from("deals").update({ buyer_confirmed_at: new Date().toISOString() }).eq("id", d.id).is("buyer_confirmed_at", null).in("status", ["open", "review"]).select("id");
    if (up.error) throw up.error;
    if (up.data?.length !== 1) return { ok: false, code: "err_deal_state" };
    await notifyUser(d.owner_id, { kind: "deal_buyer_confirmed", href: `/deals/${d.id}`, dedupeKey: `dbc:${d.id}` });
    await audit({ by: user.id, role: "customer", action: "deal.buyer_confirm", entity: "deals", entityId: d.id });
    revalidatePath(`/deals/${d.id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** เจ้าหน้าที่ตรวจหลักฐาน: อนุมัติ → คำนวณค่านายหน้าจาก snapshot + ออกใบแจ้ง (payments kind commission) / ส่งกลับให้แก้ */
export async function reviewDealAction(dealId: string, decision: "approve" | "return", note?: string): Promise<Result<{ paymentId?: string }>> {
  try {
    await assertFeature("deals");
    const staff = await needStaff();
    const d = await loadDeal(dealId);
    if (d.owner_id === staff.id || d.buyer_id === staff.id) return { ok: false, code: "err_self_review" };
    if (d.status !== "review") return { ok: false, code: "err_deal_state" };
    const n = (note ?? "").trim().slice(0, 300);
    if (/[<>]/.test(n)) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    if (decision === "return") {
      if (n.length < 3) return { ok: false, code: "err_review_note" };
      const up = await admin.from("deals").update({ status: "open", review_note: n, reviewed_by: staff.id, reviewed_at: new Date().toISOString() }).eq("id", d.id).eq("status", "review").select("id");
      if (up.error || up.data?.length !== 1) return { ok: false, code: "err_deal_state" };
      await notifyUser(d.owner_id, { kind: "deal_returned", href: `/deals/${d.id}`, dedupeKey: `dr:${d.id}:${Date.now()}` });
      await audit({ by: staff.id, role: "staff", action: "deal.return", entity: "deals", entityId: d.id });
      revalidatePath("/admin/deals"); revalidatePath(`/deals/${d.id}`);
      return { ok: true };
    }
    if (decision !== "approve") return { ok: false, code: "err_unknown" };
    const s = await loadDealSettings();
    const gross = commissionAmount({ kind: d.terms_kind as CommissionKind, value: Number(d.terms_value) }, Number(d.deal_price_thb));
    const inv = invoiceFor(gross, Number(d.platform_share_pct), s.vatPct);
    if (inv.platform <= 0 || inv.total <= 0) return { ok: false, code: "err_deal_price" };
    const paymentId = await createPayment({ userId: d.owner_id, kind: "commission", amount: inv.total, refType: "deal", refId: d.id, meta: { platform: inv.platform, vat: inv.vat, commission: inv.commission } });
    const up = await admin.from("deals").update({
      status: "invoiced", commission_thb: inv.commission, platform_thb: inv.platform, agent_share_thb: inv.agentShare, vat_thb: inv.vat,
      payment_id: paymentId, reviewed_by: staff.id, reviewed_at: new Date().toISOString(), review_note: n || null,
    }).eq("id", d.id).eq("status", "review").select("id");
    if (up.error || up.data?.length !== 1) {
      await admin.from("payments").update({ status: "cancelled" }).eq("id", paymentId).eq("status", "awaiting_payment").select("id");
      return { ok: false, code: "err_deal_state" };
    }
    await notifyUser(d.owner_id, { kind: "deal_invoiced", href: `/pay/${paymentId}`, dedupeKey: `di:${d.id}` });
    await audit({ by: staff.id, role: "staff", action: "deal.approve", entity: "deals", entityId: d.id, detail: { commission: inv.commission, platform: inv.platform, vat: inv.vat } });
    revalidatePath("/admin/deals"); revalidatePath(`/deals/${d.id}`);
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

/** ยกเลิกดีล — เจ้าของ (ขณะยังเปิดอยู่) หรือเจ้าหน้าที่ (ก่อนมีสลิปชำระ) ; ยกเลิกก่อนโอน = ไม่เกิดรายได้ */
export async function cancelDealAction(dealId: string, reason: string): Promise<Result> {
  try {
    await assertFeature("deals");
    const user = await needUser();
    const d = await loadDeal(dealId);
    const r = cleanText(reason, 300);
    if (!r || r.length < 3) return { ok: false, code: "err_review_note" };
    const admin = supabaseAdmin();
    const staff = (await isStaffUser(user.id)) || (await isAdminUser(user.id));
    const isOwner = d.owner_id === user.id;
    if (!staff && !isOwner) return { ok: false, code: "err_forbidden" };
    if (!canMoveDeal(d.status, "cancelled") || (isOwner && !staff && d.status !== "open")) return { ok: false, code: "err_deal_state" };
    if (d.payment_id) {
      const { data: p } = await admin.from("payments").select("status").eq("id", d.payment_id).maybeSingle();
      if (p && !["awaiting_payment", "rejected", "cancelled"].includes(p.status)) return { ok: false, code: "err_deal_state" };
      await admin.from("payments").update({ status: "cancelled" }).eq("id", d.payment_id).in("status", ["awaiting_payment", "rejected"]).select("id");
    }
    const up = await admin.from("deals").update({ status: "cancelled", cancel_reason: r }).eq("id", d.id).in("status", ACTIVE).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_deal_state" };
    const other = isOwner ? d.buyer_id : d.owner_id;
    await notifyUser(other, { kind: "deal_cancelled", href: `/deals/${d.id}`, dedupeKey: `dc:${d.id}` });
    await audit({ by: user.id, role: staff ? "staff" : "owner", action: "deal.cancel", entity: "deals", entityId: d.id });
    revalidatePath("/deals"); revalidatePath(`/deals/${d.id}`); revalidatePath("/admin/deals");
    return { ok: true };
  } catch (e) { return fail(e); }
}

// ───────────────────────── ตั้งค่า (แอดมิน) ─────────────────────────
export async function saveDealSettingsAction(v: Record<string, number>): Promise<Result> {
  try {
    const me = await requireAdmin();
    const num = (k: string) => Number(v[k]);
    const rows = {
      sale_pct_default: num("salePctDefault"), sale_pct_min: num("salePctMin"), sale_pct_max: num("salePctMax"),
      rent_months_default: num("rentMonthsDefault"), rent_months_min: num("rentMonthsMin"), rent_months_max: num("rentMonthsMax"),
      tail_days_default: Math.round(num("tailDaysDefault")), tail_days_max: Math.round(num("tailDaysMax")),
      agent_platform_share_pct: num("agentPlatformSharePct"), vat_pct: num("vatPct"), leak_estimate_pct: num("leakEstimatePct"),
    };
    if (Object.values(rows).some((x) => !Number.isFinite(x))) return { ok: false, code: "err_deal_settings" };
    const up = await supabaseAdmin().from("deal_settings").update({ ...rows, updated_by: me.id }).eq("id", 1).select("id");
    if (up.error) return { ok: false, code: "err_deal_settings" }; // CHECK ในฐานข้อมูลกันค่าผิดช่วง
    if (up.data?.length !== 1) return { ok: false, code: "err_deal_settings" };
    await audit({ by: me.id, role: "admin", action: "settings.deals", entity: "deal_settings", detail: { sale_max: rows.sale_pct_max, tail: rows.tail_days_default, vat: rows.vat_pct } });
    revalidatePath("/admin/deals");
    return { ok: true };
  } catch (e) { return fail(e); }
}

