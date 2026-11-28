import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** เข้ารหัสข้อมูลส่วนบุคคลฝั่งเซิร์ฟเวอร์ด้วย AES-256-GCM (กุญแจ PII_ENC_KEY = base64 ของ 32 ไบต์)
 *  รูปแบบ "v1.<iv>.<tag>.<ciphertext>" (base64url) และผูกกับ AAD (เช่น user id) กันเอาข้อมูลคนหนึ่งไปสวมอีกคน */
export function piiKey(): Buffer | null {
  const raw = process.env.PII_ENC_KEY;
  if (!raw) return null;
  const k = Buffer.from(raw, "base64");
  return k.length === 32 ? k : null;
}
export const piiConfigured = () => piiKey() !== null;

export function encryptPii(plain: string, aad: string, key = piiKey()): string {
  if (!key) throw new Error("err_pii_not_configured");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptPii(blob: string, aad: string, key = piiKey()): string {
  if (!key) throw new Error("err_pii_not_configured");
  const [v, iv, tag, ct] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("err_pii_bad_blob");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
