import { createHmac, timingSafeEqual, randomInt } from "node:crypto";

/** ลายเซ็น webhook ของ LINE = base64(HMAC-SHA256(channelSecret, rawBody)) — เทียบแบบเวลาคงที่ */
export function lineSignature(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
}
export function verifyLineSignature(secret: string, rawBody: string, header: string | null): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(lineSignature(secret, rawBody));
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ไม่มี 0/O/1/I (ผู้ใช้อ่านจากจอแล้วพิมพ์)
export function newLinkCode(): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}
export const LINK_CODE_RE = /^(?:LINK\s+)?([A-Z2-9]{8})$/;
export function parseLinkCode(text: string): string | null {
  const m = LINK_CODE_RE.exec(text.trim().toUpperCase());
  return m ? m[1] : null;
}
export function hashLinkCode(code: string, key: string): string {
  return createHmac("sha256", key).update(code.trim().toUpperCase()).digest("hex");
}
