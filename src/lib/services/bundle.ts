import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { bangkokToday, missingLogDates, bangkokHourOf, progressSeries, type QuoteItem } from "./rules";
import { getType, signMedia, type MediaRow, type OrderRow, type ServiceType, type SignedMedia, type Viewer } from "./server";

export type Bundle = Awaited<ReturnType<typeof loadBundle>>;

const MEDIA_COLS = "id, order_id, kind, log_id, ref_id, stage, storage_path, caption, uploaded_by, taken_at, created_at";

/** ทุกอย่างของใบงานที่หน้าจอต้องใช้ — ลูกค้าไม่เห็นรูปที่ผู้ให้บริการยังไม่ส่งรายงาน (ยังไม่ผูก log) */
export async function loadBundle(order: OrderRow, viewer: Viewer, userId: string, opts: { reminderHour?: number } = {}) {
  const admin = supabaseAdmin();
  const id = order.id;
  const [type, prov, quotes, ms, phases, logs, media, comments, changes, insp, defects, claims, review, disputes, findingsQ, reportQ, delivQ] = await Promise.all([
    getType(order.service_code),
    order.provider_id ? admin.from("service_providers").select("id, name, kind, is_house, rating_avg, rating_count, status, owner_user").eq("id", order.provider_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("service_quotes").select("id, version, items, subtotal, duration_days, proposed_start, deposit_pct, progress_pct, handover_pct, retention_pct, phases, note, status, created_at").eq("order_id", id).order("version", { ascending: false }),
    admin.from("service_milestones").select("id, seq, kind, label, pct, amount_thb, status, payment_id, due_at, paid_at").eq("order_id", id).order("seq"),
    admin.from("service_phases").select("id, seq, title, weight, planned_start, planned_end, status, done_at").eq("order_id", id).order("seq"),
    admin.from("service_logs").select("id, log_date, author_id, summary, progress_pct, tasks, delay_reason, delay_days, issues, created_at, updated_at").eq("order_id", id).order("log_date", { ascending: false }),
    admin.from("service_media").select(MEDIA_COLS).eq("order_id", id).order("created_at"),
    admin.from("service_comments").select("id, author_id, author_role, body, media_id, log_id, masked, created_at").eq("order_id", id).order("created_at"),
    admin.from("service_changes").select("id, title, detail, amount_thb, days_delta, status, created_at, decided_at").eq("order_id", id).order("created_at", { ascending: false }),
    admin.from("service_inspections").select("id, round, status, created_at, submitted_at").eq("order_id", id).order("round", { ascending: false }),
    admin.from("service_defects").select("id, item_id, round, title, detail, status, due_on, fixed_note, fixed_at, verified_at").eq("order_id", id).order("created_at"),
    admin.from("service_warranty_claims").select("id, title, detail, status, resolution, created_at, resolved_at").eq("order_id", id).order("created_at", { ascending: false }),
    admin.from("service_reviews").select("id, ratings, rating, comment, created_at").eq("order_id", id).maybeSingle(),
    admin.from("service_disputes").select("id, reason, from_status, status, resolution, created_at, resolved_at, opened_by").eq("order_id", id).order("created_at", { ascending: false }),
    admin.from("service_findings").select("id, seq, section, severity, title, detail, cost_min, cost_max, fix_status, fix_note").eq("order_id", id).order("seq"),
    admin.from("service_reports").select("order_id, summary, score, repair_min, repair_max, updated_at").eq("order_id", id).maybeSingle(),
    admin.from("service_deliverables").select("id, kind, label, storage_path, url, mime, size_bytes, created_at").eq("order_id", id).order("created_at"),
  ]);
  // ลูกค้าเห็นรายงานตรวจหลังส่งมอบเท่านั้น (ฉบับร่างของผู้ตรวจยังไม่เห็น) — ตรงกับนโยบาย RLS can_see_service_report
  const reportVisible = viewer !== "customer" || ["ready_for_inspection", "accepted", "awaiting_retention", "warranty", "closed", "disputed"].includes(order.status);
  const payIds = ((ms.data ?? []) as { payment_id: string | null }[]).map((m) => m.payment_id).filter((x): x is string => !!x);
  const payRows = payIds.length ? ((await admin.from("payments").select("id, status, ref_code").in("id", payIds)).data ?? []) : [];
  const payments: Record<string, { status: string; ref_code: string }> = Object.fromEntries(payRows.map((p) => [p.id as string, { status: p.status as string, ref_code: p.ref_code as string }]));
  const inspList = (insp.data ?? []) as { id: string; round: number; status: string; created_at: string; submitted_at: string | null }[];
  const latestInsp = inspList[0] ?? null;
  const items = latestInsp ? ((await admin.from("service_inspection_items").select("id, seq, title, status, note, custom").eq("inspection_id", latestInsp.id).order("seq")).data ?? []) : [];

  const delivRows = reportVisible ? ((delivQ.data ?? []) as { id: string; kind: string; label: string | null; storage_path: string | null; url: string | null; mime: string | null; size_bytes: number | null; created_at: string }[]) : [];
  const delivPaths = delivRows.filter((d) => d.kind === "file" && d.storage_path).map((d) => d.storage_path as string);
  const delivSigned = delivPaths.length ? ((await admin.storage.from("service-deliverables").createSignedUrls(delivPaths, 3600)).data ?? []) : [];
  const delivUrl = new Map(delivSigned.map((x) => [x.path, x.signedUrl]));
  const deliverables = delivRows.map((d) => ({ id: d.id, kind: d.kind as "file" | "link", label: d.label, mime: d.mime, size: d.size_bytes == null ? null : Number(d.size_bytes), url: d.kind === "link" ? d.url : (delivUrl.get(d.storage_path ?? "") ?? null) })).filter((d) => d.url);
  const allMedia = (media.data ?? []) as MediaRow[];
  const visible = allMedia.filter((m) => (viewer === "staff" || m.log_id !== null || m.kind !== "log" || m.uploaded_by === userId) && (reportVisible || m.kind !== "finding"));
  const signed: SignedMedia[] = await signMedia(visible);
  const byLog = new Map<string, SignedMedia[]>();
  const byRef = new Map<string, SignedMedia[]>();
  const loose: SignedMedia[] = [];
  const request: SignedMedia[] = [];
  const claimPhotos: SignedMedia[] = [];
  for (const m of signed) {
    if (m.kind === "log") { if (m.log_id) byLog.set(m.log_id, [...(byLog.get(m.log_id) ?? []), m]); else loose.push(m); }
    else if (m.kind === "request") request.push(m);
    else if (m.kind === "claim") claimPhotos.push(m);
    else if (m.ref_id) byRef.set(m.ref_id, [...(byRef.get(m.ref_id) ?? []), m]);
  }

  // บริหารทรัพย์เช่า: ภาพรวมสัญญาเช่า/ใบแจ้งหนี้/แจ้งซ่อมของทรัพย์นี้ (เฉพาะสัญญาของเจ้าของใบงาน; ไม่เปิดเผยตัวผู้เช่า; ผู้ให้บริการเห็นหลังเจ้าของเซ็นสัญญาบริการ)
  let rental: { rent: number; due_day: number; start: string; end: string; invoices: { period: string; due_date: string; amount: number; status: string }[]; repairs: { title: string; status: string }[] } | null = null;
  if (order.service_code === "rental_mgmt" && order.listing_id && (viewer !== "provider" || order.signed_at)) {
    const { data: c } = await admin.from("contracts").select("id, rent_thb, due_day, start_date, end_date").eq("listing_id", order.listing_id).eq("owner_id", order.customer_id).eq("status", "signed").order("start_date", { ascending: false }).limit(1).maybeSingle();
    if (c) {
      const [inv, rep] = await Promise.all([
        admin.from("rent_invoices").select("period, due_date, amount_thb, status").eq("contract_id", c.id).order("period", { ascending: false }).limit(6),
        admin.from("maintenance_requests").select("title, status").eq("contract_id", c.id).in("status", ["open", "in_progress"]).order("created_at", { ascending: false }).limit(10),
      ]);
      rental = { rent: Number(c.rent_thb), due_day: Number(c.due_day), start: c.start_date as string, end: c.end_date as string, invoices: (inv.data ?? []).map((i) => ({ period: i.period as string, due_date: i.due_date as string, amount: Number(i.amount_thb), status: i.status as string })), repairs: (rep.data ?? []).map((r) => ({ title: r.title as string, status: r.status as string })) };
    }
  }
  const today = bangkokToday();
  const logRows = (logs.data ?? []) as { id: string; log_date: string; progress_pct: number; summary: string; tasks: { t: string; done: boolean }[]; delay_reason: string | null; delay_days: number | null; issues: string | null; created_at: string; author_id: string; updated_at: string }[];
  const phaseRows = (phases.data ?? []) as { id: string; seq: number; title: string; weight: number; planned_start: string | null; planned_end: string | null; status: string; done_at: string | null }[];
  const hasPlan = !!order.start_date && !!order.end_date && phaseRows.length > 0;
  const series = hasPlan ? progressSeries({ phases: phaseRows, logs: logRows, start: order.start_date!, end: order.end_date!, today }) : [];
  const live = ["in_progress", "rework"].includes(order.status) && (type as ServiceType | null)?.flow === "project"; // เตือน/แสดงวันขาดรายงานเฉพาะโปรเจกต์ — งานนัดเข้าทำรายงานตามรอบ
  const missing = live && order.started_at ? missingLogDates({ start: order.started_at.slice(0, 10) > (order.start_date ?? "") ? order.started_at.slice(0, 10) : order.start_date, today, hourNow: bangkokHourOf(), reminderHour: opts.reminderHour ?? 17, logDates: logRows.map((l) => l.log_date) }) : [];

  return {
    type: type as ServiceType | null,
    provider: prov.data as { id: string; name: string; kind: string; is_house: boolean; rating_avg: number; rating_count: number; status: string; owner_user: string } | null,
    quotes: (quotes.data ?? []) as { id: string; version: number; items: QuoteItem[]; subtotal: number; duration_days: number; proposed_start: string; deposit_pct: number; progress_pct: number; handover_pct: number; retention_pct: number; phases: { title: string; weight: number; days: number }[]; note: string | null; status: string; created_at: string }[],
    milestones: (ms.data ?? []) as { id: string; seq: number; kind: string; label: string; pct: number | null; amount_thb: number; status: string; payment_id: string | null; due_at: string | null; paid_at: string | null }[],
    phases: phaseRows,
    logs: logRows.map((l) => ({ ...l, photos: byLog.get(l.id) ?? [] })),
    looseLogPhotos: loose,
    requestPhotos: request,
    claimPhotos,
    photosByRef: byRef,
    comments: (comments.data ?? []) as { id: string; author_id: string; author_role: string; body: string; media_id: string | null; log_id: string | null; masked: boolean; created_at: string }[],
    changes: (changes.data ?? []) as { id: string; title: string; detail: string | null; amount_thb: number; days_delta: number; status: string; created_at: string }[],
    inspection: latestInsp,
    inspectionItems: items as { id: string; seq: number; title: string; status: string; note: string | null; custom: boolean }[],
    defects: (defects.data ?? []) as { id: string; item_id: string | null; round: number; title: string; detail: string | null; status: string; due_on: string | null; fixed_note: string | null; fixed_at: string | null; verified_at: string | null }[],
    claims: (claims.data ?? []) as { id: string; title: string; detail: string | null; status: string; resolution: string | null; created_at: string; resolved_at: string | null }[],
    review: review.data as { id: string; ratings: Record<string, number>; rating: number; comment: string | null; created_at: string } | null,
    disputes: (disputes.data ?? []) as { id: string; reason: string; from_status: string | null; status: string; resolution: string | null; created_at: string; resolved_at: string | null; opened_by: string }[],
    findings: (reportVisible ? ((findingsQ.data ?? []) as { id: string; seq: number; section: string; severity: string; title: string; detail: string | null; cost_min: number | null; cost_max: number | null; fix_status: string | null; fix_note: string | null }[]).map((f) => ({ ...f, cost_min: f.cost_min == null ? null : Number(f.cost_min), cost_max: f.cost_max == null ? null : Number(f.cost_max) })) : []),
    deliverables, rental,
    report: (reportVisible ? (reportQ.data as { order_id: string; summary: string; score: number | null; repair_min: number; repair_max: number; updated_at: string } | null) : null),
    payments, series, today, missingDates: missing,
  };
}
