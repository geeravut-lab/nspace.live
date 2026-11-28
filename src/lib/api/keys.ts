import { createHash, randomBytes } from "node:crypto";

// API key: nsk_live_<32 ตัวอักษร> — เก็บในฐานข้อมูลเฉพาะ SHA-256 (แสดงให้เห็นครั้งเดียวตอนสร้าง)
export const KEY_RE = /^nsk_(live|test)_[A-Za-z0-9]{32}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateKey(env: "live" | "test" = "live"): { key: string; prefix: string; hash: string } {
  const bytes = randomBytes(32);
  let body = "";
  for (let i = 0; i < 32; i++) body += ALPHABET[bytes[i] % ALPHABET.length]; // 256 % 62 มีอคติเล็กน้อย ยังเกิน 190 บิตของความสุ่ม
  const key = `nsk_${env}_${body}`;
  return { key, prefix: key.slice(0, 13), hash: hashKey(key) };
}

/** อ่าน Authorization: Bearer <key> — รูปแบบผิด = null (ไม่ต้องไปค้นฐานข้อมูล) */
export function parseBearer(header: string | null | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return m && KEY_RE.test(m[1]) ? m[1] : null;
}
