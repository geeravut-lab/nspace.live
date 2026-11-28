import { createHash } from "node:crypto";

export type Terms = { listingId: string; ownerId: string; tenantId: string; rent: number; deposit: number; start: string; end: string; dueDay: number; template: string };

/** แฮชของ "ข้อตกลง" — คำนวณจากเนื้อหาที่ตกลงกัน (ลำดับ key คงที่); เซ็นแล้วแก้ไม่ได้ */
export function termsHash(t: Terms): string {
  const canon = JSON.stringify([t.template, t.listingId, t.ownerId, t.tenantId, Number(t.rent).toFixed(2), Number(t.deposit).toFixed(2), t.start, t.end, t.dueDay]);
  return createHash("sha256").update(canon).digest("hex");
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function validateTerms(i: { rent: number; deposit: number; start: string; end: string; dueDay: number }, today: string): string | null {
  if (!Number.isFinite(i.rent) || i.rent <= 0 || i.rent > 10_000_000) return "err_contract_rent";
  if (!Number.isFinite(i.deposit) || i.deposit < 0 || i.deposit > i.rent * 6) return "err_contract_deposit";
  if (!DATE.test(i.start) || !DATE.test(i.end)) return "err_contract_dates";
  if (i.end <= i.start) return "err_contract_dates";
  if (i.start < today) return "err_contract_dates";
  const months = (new Date(i.end).getTime() - new Date(i.start).getTime()) / (30 * 86_400_000);
  if (months > 36) return "err_contract_long"; // เกิน 3 ปีต้องจดทะเบียน — ให้ทำนอกระบบ
  if (!Number.isInteger(i.dueDay) || i.dueDay < 1 || i.dueDay > 28) return "err_contract_dueday";
  return null;
}

/** ชื่อที่เซ็น (พิมพ์) ต้องเป็นชื่อจริงอย่างน้อย 2 คำ/อักษร ไม่ใช่ตัวเลขล้วน */
export function validSignerName(s: string): boolean {
  const t = String(s ?? "").trim();
  return t.length >= 4 && t.length <= 120 && !/[<>\d]{3,}/.test(t) && /\S+\s+\S+/.test(t);
}

export const MAX_REPAIR_OPEN = 10;
