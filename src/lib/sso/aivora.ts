// Aivora SSO — ฟังก์ชันบริสุทธิ์ (ทดสอบได้) ดู docs/SSO-Aivora-Supabase.md
import { createHash } from "node:crypto";

export const AIVORA_DEFAULT_HUB = "https://aivora-lc.netlify.app";
export const AIVORA_DEFAULT_SLUG = "nspace";
export const SSO_EMAIL_DOMAIN = "nspace.live";

export type AivoraUser = { id: string; displayName: string | null; avatarUrl: string | null; email: string | null };

/** ตั๋วจาก hub: ข้อความสั้น ๆ ไม่มีช่องว่าง/อักขระควบคุม */
export function validTicket(t: unknown): t is string {
  return typeof t === "string" && t.length >= 8 && t.length <= 2048 && /^[\w\-.~+/=]+$/.test(t);
}

const nullableString = (v: unknown) => v === null || v === undefined || typeof v === "string";

/**
 * ตรวจ payload ที่ hub ตอบกลับ
 * - display_name / email / avatar_url เป็น null ได้ (ผู้ใช้ LINE มักไม่มีอีเมล) ห้ามเช็ก typeof === 'string' อย่างเดียว
 * - user.id ต้องเป็น string ไม่ว่าง
 * - firebase เป็น null เสมอสำหรับแอป Supabase — ไม่ใช่ error
 * - ไม่รับ roles จาก hub มาใช้กำหนดสิทธิ์
 */
export function parseExchangePayload(raw: unknown): { user: AivoraUser; appSlug: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const u = o.user;
  if (!u || typeof u !== "object") return null;
  const user = u as Record<string, unknown>;
  if (typeof user.id !== "string" || user.id.trim() === "" || user.id.length > 200) return null;
  if (!nullableString(user.display_name) || !nullableString(user.email) || !nullableString(user.avatar_url)) return null;
  if (typeof o.app_slug !== "string") return null;
  const clean = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const avatar = clean(user.avatar_url, 500);
  return {
    appSlug: o.app_slug,
    user: {
      id: user.id,
      displayName: clean(user.display_name, 80),
      avatarUrl: avatar && /^https:\/\//i.test(avatar) ? avatar : null,
      email: clean(user.email, 254),
    },
  };
}

/**
 * อีเมลสังเคราะห์ของผู้ใช้ SSO — ใช้อีเมลสังเคราะห์เสมอ (ไม่ใช้อีเมลจาก hub)
 * เพราะ hub ไม่ได้บอกว่าอีเมลผ่านการยืนยันหรือยัง: ถ้าใช้อีเมลจริงสร้างบัญชี คนอื่นที่ยืนยันอีเมลเดียวกันด้วย Google/สมัครเอง
 * จะถูกผูกเข้ากับบัญชีนี้โดยอัตโนมัติ = ยึดบัญชีได้ (กฎข้อ 3 ของ SSO: ห้ามผูกด้วยอีเมล)
 */
export function syntheticEmail(aivoraUserId: string): string {
  const h = createHash("sha256").update(aivoraUserId).digest("hex").slice(0, 32);
  return `aivora+${h}@${SSO_EMAIL_DOMAIN}`;
}

export function isSyntheticSsoEmail(email: string | null | undefined): boolean {
  return Boolean(email && /^aivora\+[0-9a-f]{32}@/.test(email));
}

export type ExchangeFailure = { status: 400 | 401 | 403 | 500 | 502; code: string };

/** ปุ่ม "เข้าสู่ระบบด้วย LINE (Aivora)" (ขั้นที่ 8) — return ต้องเป็น callback ของเว็บนี้ที่ลงทะเบียนไว้ที่ hub */
export function authorizeUrl(hub: string, slug: string, siteUrl: string): string {
  const callback = `${siteUrl.replace(/\/+$/, "")}/sso/callback`;
  return `${hub.replace(/\/+$/, "")}/sso/authorize?app=${encodeURIComponent(slug)}&return=${encodeURIComponent(callback)}`;
}
