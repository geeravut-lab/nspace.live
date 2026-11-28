"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, fail, isUuid, needUser, type Result } from "@/lib/engage/server";
import { notifyUser } from "@/lib/notify/server";
import { trackEvent } from "@/lib/analytics/server";
import { termsHash, validateTerms, validSignerName, MAX_REPAIR_OPEN } from "@/lib/contracts";
import { createPayment } from "@/lib/pay/server";
import { dueDateFor, invoicePeriods } from "@/lib/pay/rules";

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

async function loadContract(id: unknown) {
  if (!isUuid(id)) throw new Error("err_unknown");
  const { data } = await supabaseAdmin().from("contracts").select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("err_unknown");
  return data;
}
const terms = (c: { listing_id: string; owner_id: string; tenant_id: string; rent_thb: number; deposit_thb: number; start_date: string; end_date: string; due_day: number; template_version: string }) =>
  ({ listingId: c.listing_id, ownerId: c.owner_id, tenantId: c.tenant_id, rent: Number(c.rent_thb), deposit: Number(c.deposit_thb), start: c.start_date, end: c.end_date, dueDay: c.due_day, template: c.template_version });

/** เจ้าของร่างสัญญาเช่า — ผู้เช่าต้องเคยคุยกับเจ้าของเรื่องทรัพย์นี้ (มีห้องแชต/ลีด) */
export async function createContractAction(input: { listingId: string; tenantId: string; rent: number; deposit: number; start: string; end: string; dueDay: number }): Promise<Result<{ id: string }>> {
  try {
    const user = await needUser();
    if (!isUuid(input.listingId) || !isUuid(input.tenantId)) return { ok: false, code: "err_unknown" };
    if (input.tenantId === user.id) return { ok: false, code: "err_self_action" };
    const bad = validateTerms(input, today());
    if (bad) return { ok: false, code: bad };
    const admin = supabaseAdmin();
    const { data: l } = await admin.from("listings").select("id, owner_id, deleted_at").eq("id", input.listingId).maybeSingle();
    if (!l || l.owner_id !== user.id || l.deleted_at) return { ok: false, code: "err_listing_notfound" };
    const { data: conv } = await admin.from("conversations").select("id").eq("listing_id", l.id).eq("buyer_id", input.tenantId).maybeSingle();
    const { data: lead } = await admin.from("leads").select("id").eq("listing_id", l.id).eq("buyer_id", input.tenantId).maybeSingle();
    if (!conv && !lead) return { ok: false, code: "err_contract_tenant" };
    const ins = await admin.from("contracts").insert({ listing_id: l.id, owner_id: user.id, tenant_id: input.tenantId, rent_thb: input.rent, deposit_thb: input.deposit, start_date: input.start, end_date: input.end, due_day: input.dueDay }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("contract_failed");
    await audit({ by: user.id, role: "owner", action: "contract.create", entity: "contracts", entityId: ins.data[0].id });
    revalidatePath("/contracts");
    return { ok: true, id: ins.data[0].id };
  } catch (e) { return fail(e); }
}

/** เจ้าของเซ็นและส่งให้ผู้เช่า: ล็อกเนื้อหา (แฮช) — หลังนี้แก้ไม่ได้ */
export async function sendContractAction(id: string, signerName: string): Promise<Result> {
  try {
    const user = await needUser();
    const c = await loadContract(id);
    if (c.owner_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (c.status !== "draft") return { ok: false, code: "err_contract_state" };
    if (!validSignerName(signerName)) return { ok: false, code: "err_signer_name" };
    const up = await supabaseAdmin().from("contracts").update({ status: "sent", terms_hash: termsHash(terms(c)), owner_signed_at: new Date().toISOString(), owner_signed_name: signerName.trim() }).eq("id", id).eq("status", "draft").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_contract_state" };
    await notifyUser(c.tenant_id, { kind: "contract_sent", href: `/contracts/${id}`, dedupeKey: `cs:${id}` });
    await audit({ by: user.id, role: "owner", action: "contract.send", entity: "contracts", entityId: id });
    revalidatePath(`/contracts/${id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function signContractAction(id: string, signerName: string): Promise<Result> {
  try {
    const user = await needUser();
    const c = await loadContract(id);
    if (c.tenant_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (c.status !== "sent") return { ok: false, code: "err_contract_state" };
    if (!validSignerName(signerName)) return { ok: false, code: "err_signer_name" };
    if (c.terms_hash !== termsHash(terms(c))) return { ok: false, code: "err_contract_tampered" };
    const up = await supabaseAdmin().from("contracts").update({ status: "signed", tenant_signed_at: new Date().toISOString(), tenant_signed_name: signerName.trim() }).eq("id", id).eq("status", "sent").select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_contract_state" };
    await notifyUser(c.owner_id, { kind: "contract_signed", href: `/contracts/${id}`, dedupeKey: `cg:${id}` });
    await audit({ by: user.id, role: "customer", action: "contract.sign", entity: "contracts", entityId: id });
    await trackEvent("contract_signed", user.id);
    revalidatePath(`/contracts/${id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function cancelContractAction(id: string): Promise<Result> {
  try {
    const user = await needUser();
    const c = await loadContract(id);
    if (c.owner_id !== user.id && c.tenant_id !== user.id) return { ok: false, code: "err_forbidden" };
    const to = c.status === "signed" ? "ended" : "cancelled";
    if (c.status === "signed" && c.owner_id !== user.id) return { ok: false, code: "err_forbidden" }; // ยกเลิกสัญญาที่เซ็นแล้ว = เจ้าของ (ตกลงกันนอกระบบ)
    if (!["draft", "sent", "signed"].includes(c.status)) return { ok: false, code: "err_contract_state" };
    const up = await supabaseAdmin().from("contracts").update({ status: to }).eq("id", id).eq("status", c.status).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_contract_state" };
    await audit({ by: user.id, action: "contract.cancel", entity: "contracts", entityId: id, detail: { to } });
    revalidatePath(`/contracts/${id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ออกใบแจ้งหนี้ค่าเช่าทุกงวดที่ยังไม่มี (ไม่เกิน 12 งวดต่อครั้ง) */
export async function issueInvoicesAction(contractId: string): Promise<Result<{ created: number }>> {
  try {
    const user = await needUser();
    const c = await loadContract(contractId);
    if (c.owner_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (c.status !== "signed") return { ok: false, code: "err_contract_state" };
    const periods = invoicePeriods(c.start_date, c.end_date).slice(0, 12);
    const rows = periods.map((p) => ({ contract_id: c.id, period: p, due_date: dueDateFor(p, c.due_day), amount_thb: Number(c.rent_thb) }));
    const ins = await supabaseAdmin().from("rent_invoices").upsert(rows, { onConflict: "contract_id,period", ignoreDuplicates: true }).select("id");
    if (ins.error) throw ins.error;
    const created = ins.data?.length ?? 0;
    if (created > 0) await notifyUser(c.tenant_id, { kind: "invoice_issued", href: `/contracts/${c.id}`, dedupeKey: `ii:${c.id}:${new Date().toISOString().slice(0, 10)}` });
    await audit({ by: user.id, role: "owner", action: "rent.invoice_issue", entity: "contracts", entityId: c.id, detail: { created } });
    revalidatePath(`/contracts/${c.id}`);
    return { ok: true, created };
  } catch (e) { return fail(e); }
}

/** ผู้เช่ากดชำระใบแจ้งหนี้ → สร้างรายการชำระ (PromptPay + สลิป → รอตรวจ) */
export async function payInvoiceAction(invoiceId: string): Promise<Result<{ paymentId: string }>> {
  try {
    const user = await needUser();
    if (!isUuid(invoiceId)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: inv } = await admin.from("rent_invoices").select("id, contract_id, amount_thb, status").eq("id", invoiceId).maybeSingle();
    if (!inv) return { ok: false, code: "err_unknown" };
    const { data: c } = await admin.from("contracts").select("tenant_id").eq("id", inv.contract_id).maybeSingle();
    if (!c || c.tenant_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (inv.status !== "issued") return { ok: false, code: "err_invoice_state" };
    const { data: open } = await admin.from("payments").select("id").eq("kind", "rent").eq("ref_id", invoiceId).in("status", ["awaiting_payment", "awaiting_review"]).limit(1);
    if (open?.length) return { ok: true, paymentId: open[0].id };
    const paymentId = await createPayment({ userId: user.id, kind: "rent", amount: Number(inv.amount_thb), refType: "rent_invoice", refId: invoiceId });
    return { ok: true, paymentId };
  } catch (e) { return fail(e); }
}

export async function createRepairAction(contractId: string, title: string, detail?: string): Promise<Result> {
  try {
    const user = await needUser();
    const c = await loadContract(contractId);
    if (c.tenant_id !== user.id) return { ok: false, code: "err_forbidden" };
    if (c.status !== "signed") return { ok: false, code: "err_contract_state" };
    const t = cleanText(title, 120);
    const d = detail ? cleanText(detail, 1000) : null;
    if (!t || t.length < 3 || (detail && !d)) return { ok: false, code: "err_message_invalid" };
    const admin = supabaseAdmin();
    const { count } = await admin.from("maintenance_requests").select("id", { count: "exact", head: true }).eq("contract_id", c.id).in("status", ["open", "in_progress"]);
    if ((count ?? 0) >= MAX_REPAIR_OPEN) return { ok: false, code: "err_rate_limited" };
    const ins = await admin.from("maintenance_requests").insert({ contract_id: c.id, listing_id: c.listing_id, tenant_id: c.tenant_id, owner_id: c.owner_id, title: t, detail: d }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("repair_failed");
    await notifyUser(c.owner_id, { kind: "repair_new", href: `/contracts/${c.id}`, dedupeKey: `rn:${ins.data[0].id}` });
    await trackEvent("repair_requested", user.id);
    revalidatePath(`/contracts/${c.id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateRepairAction(id: string, status: "in_progress" | "resolved" | "cancelled", costThb?: number): Promise<Result> {
  try {
    const user = await needUser();
    if (!isUuid(id) || !["in_progress", "resolved", "cancelled"].includes(status)) return { ok: false, code: "err_unknown" };
    const admin = supabaseAdmin();
    const { data: r } = await admin.from("maintenance_requests").select("id, owner_id, tenant_id, status, contract_id").eq("id", id).maybeSingle();
    if (!r) return { ok: false, code: "err_unknown" };
    const isOwner = r.owner_id === user.id, isTenant = r.tenant_id === user.id;
    if (!isOwner && !isTenant) return { ok: false, code: "err_forbidden" };
    if (isTenant && status !== "cancelled") return { ok: false, code: "err_forbidden" };
    if (!["open", "in_progress"].includes(r.status)) return { ok: false, code: "err_repair_state" };
    if (costThb != null && (!Number.isFinite(costThb) || costThb < 0 || costThb > 10_000_000)) return { ok: false, code: "err_unknown" };
    const up = await admin.from("maintenance_requests").update({ status, cost_thb: status === "resolved" ? (costThb ?? null) : null, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", id).in("status", ["open", "in_progress"]).select("id");
    if (up.error || up.data?.length !== 1) return { ok: false, code: "err_repair_state" };
    await notifyUser(isOwner ? r.tenant_id : r.owner_id, { kind: "repair_update", href: `/contracts/${r.contract_id}`, dedupeKey: `ru:${id}:${status}` });
    revalidatePath(`/contracts/${r.contract_id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}
