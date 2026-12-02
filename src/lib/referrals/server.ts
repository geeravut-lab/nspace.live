import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { cleanText } from "@/lib/engage/server";

export type RefKind = "loan" | "insurance";
export const refKindOf = (code: string): RefKind | null => (code === "loan_referral" ? "loan" : code === "insurance_referral" ? "insurance" : null);
export const INCOME = ["lt30", "30_60", "60_100", "gt100"] as const;
export const EMPLOY = ["salaried", "self", "business", "other"] as const;
export const PURPOSE = ["buy", "refinance", "construct"] as const;
export const COVER = ["home", "fire", "loan_life", "other"] as const;

export type RefPayload = Record<string, string | number | null>;
const num = (v: unknown, max: number): number | null => { if (v === "" || v == null) return null; const n = Number(String(v).replace(/,/g, "")); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : NaN; };
const pick = <T extends string>(v: unknown, list: readonly T[]): T | null => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null);

/** ตรวจ/ทำความสะอาดข้อมูลคำขอ (ไม่เชื่อ client) — คืน null ถ้าไม่ผ่าน */
export function parseReferral(kind: RefKind, raw: Record<string, unknown>): RefPayload | null {
  const name = cleanText(String(raw.name ?? ""), 120);
  const phone = String(raw.phone ?? "").trim();
  if (!name || name.length < 2 || !/^[0-9+\-\s]{8,20}$/.test(phone)) return null;
  const note = raw.note ? cleanText(String(raw.note), 500) : null;
  if (raw.note && !note) return null;
  if (kind === "loan") {
    const purpose = pick(raw.purpose, PURPOSE), income = pick(raw.income, INCOME), employment = pick(raw.employment, EMPLOY);
    const price = num(raw.price, 1e10), amount = num(raw.amount, 1e10), term = num(raw.term, 40);
    if (!purpose || !income || !employment || [price, amount, term].some((x) => Number.isNaN(x)) || !amount) return null;
    if (price != null && amount > price * 1.2) return null;
    return { name, phone, purpose, income, employment, price, amount, term, note };
  }
  const cover = pick(raw.cover, COVER), value = num(raw.value, 1e10);
  if (!cover || Number.isNaN(value)) return null;
  return { name, phone, cover, value, note };
}
export const sealReferral = (p: RefPayload, userId: string) => encryptPii(JSON.stringify(p), `referral:${userId}`);
export function openReferral(blob: string | null, userId: string): RefPayload | null {
  if (!blob) return null;
  try { return JSON.parse(decryptPii(blob, `referral:${userId}`)) as RefPayload; } catch { return null; }
}
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
export const PARTNER_STATUS = ["contacted", "approved", "declined", "closed"] as const;
