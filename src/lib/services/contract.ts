import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import type { QuoteItem, Split } from "./rules";

/** เนื้อสัญญาจ้างบริการ (ล็อกด้วย SHA-256 เมื่อลูกค้าเซ็น) — แม่แบบตั้งต้น "รอทนายตรวจ" ก่อนใช้จริง */
export function buildContractBody(t: Dict, o: {
  orderTitle: string; typeName: string; address: string | null; items: QuoteItem[]; total: number; split: Split; startDate: string; endDate: string; durationDays: number;
  warrantyDays: number; phases: { title: string; weight: number }[]; baht: (n: number) => string; note: string | null;
}): string {
  const L: string[] = [];
  L.push(t.s12_ctr_title);
  L.push(t.s12_ctr_draft);
  L.push("");
  L.push(`1. ${t.s12_ctr_parties}`);
  L.push(`   ${t.s12_ctr_parties_body}`);
  L.push(`2. ${t.s12_ctr_scope}: ${o.typeName} — ${o.orderTitle}${o.address ? ` (${o.address})` : ""}`);
  for (const i of o.items) L.push(`   • ${i.desc} — ${i.qty}${i.unit ? " " + i.unit : ""} × ${o.baht(i.unitPrice)} = ${o.baht(Math.round(i.qty * i.unitPrice * 100) / 100)}`);
  L.push(`3. ${t.s12_ctr_price}: ${o.baht(o.total)}`);
  const pay = [["s12_ms_deposit", o.split.deposit], ["s12_ms_progress", o.split.progress], ["s12_ms_handover", o.split.handover], ["s12_ms_retention", o.split.retention]] as const;
  for (const [k, pct] of pay) if (pct > 0) L.push(`   • ${(t as Record<string, string>)[k]} ${pct}% = ${o.baht(Math.round(o.total * pct) / 100)}`);
  L.push(`4. ${t.s12_ctr_schedule}: ${fmt(t.s12_ctr_schedule_body, { start: o.startDate, end: o.endDate, days: o.durationDays })}`);
  for (const p of o.phases) L.push(`   • ${p.title} (${p.weight}%)`);
  L.push(`5. ${t.s12_ctr_daily}`);
  L.push(`6. ${t.s12_ctr_accept}`);
  L.push(`7. ${fmt(t.s12_ctr_warranty, { days: o.warrantyDays })}`);
  L.push(`8. ${t.s12_ctr_change}`);
  L.push(`9. ${t.s12_ctr_cancel}`);
  L.push(`10. ${t.s12_ctr_role}`);
  if (o.note) L.push(`11. ${t.s12_ctr_note}: ${o.note}`);
  return L.join("\n");
}

/** เนื้อสัญญานัดเข้าทำ (ราคาตายตัว จ่ายเต็มก่อน) — ลูกค้าเซ็นตอนยืนยันการจอง; แม่แบบตั้งต้น "รอทนายตรวจ" */
export function buildVisitContractBody(t: Dict, o: {
  orderTitle: string; typeName: string; address: string | null; total: number; startDate: string; endDate: string; warrantyDays: number;
  phases: { title: string; weight: number }[]; baht: (n: number) => string; reportBased: boolean;
}): string {
  const L: string[] = [];
  L.push(t.s12_ctr_title);
  L.push(t.s12_ctr_draft);
  L.push("");
  L.push(`1. ${t.s12_ctr_parties}`);
  L.push(`   ${t.s12_ctr_parties_body}`);
  L.push(`2. ${t.s12_ctr_scope}: ${o.typeName} — ${o.orderTitle}${o.address ? ` (${o.address})` : ""}`);
  L.push(`3. ${t.s12_ctr_price}: ${o.baht(o.total)} — ${t.s12_vctr_payment}`);
  L.push(`4. ${t.s12_ctr_schedule}: ${fmt(t.s12_ctr_schedule_body, { start: o.startDate, end: o.endDate, days: Math.max(1, Math.round((new Date(o.endDate).getTime() - new Date(o.startDate).getTime()) / 86_400_000) + 1) })}`);
  for (const p of o.phases) L.push(`   • ${p.title}`);
  L.push(`5. ${o.reportBased ? t.s12_vctr_delivery_report : t.s12_vctr_delivery}`);
  if (o.warrantyDays > 0) L.push(`6. ${fmt(t.s12_ctr_warranty, { days: o.warrantyDays })}`);
  L.push(`${o.warrantyDays > 0 ? 7 : 6}. ${t.s12_vctr_cancel}`);
  L.push(`${o.warrantyDays > 0 ? 8 : 7}. ${t.s12_ctr_role}`);
  return L.join("\n");
}
