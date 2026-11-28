import { scamFlag } from "@/lib/chat/scam";
import { violatesRealEstateGuardrails } from "./guard";

const PHONE = /(\+?66|0)\s?[689]\d[\s-]?\d{3}[\s-]?\d{4}|(?:line|ไลน์)\s*(?:id)?\s*[:@]\s*\S+|@[a-z0-9._]{4,}|[\w.+-]+@[\w-]+\.[\w.]+/i;

/** กฎในโค้ด (ทำงานแม้ไม่มี AI): เบอร์/LINE/อีเมลในข้อความ, ภาษามิจฉาชีพ */
export function codeFindings(text: string): { code: string; note: string }[] {
  const out: { code: string; note: string }[] = [];
  if (PHONE.test(text)) out.push({ code: "contact_info", note: "phone/LINE/email in text" });
  if (scamFlag(text)) out.push({ code: "offplatform_payment", note: "scam-like phrasing" });
  if (violatesRealEstateGuardrails(text)) out.push({ code: "guaranteed_return", note: "guarantee claim" });
  return out;
}

