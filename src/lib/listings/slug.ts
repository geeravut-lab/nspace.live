import { randomBytes } from "node:crypto";

/** slug รูปแบบ <ประเภท>-<จังหวัด>-<สุ่ม 6 ตัว> เช่น house-nonthaburi-k3f9x2 (ตรงกับ check constraint ของฐานข้อมูล) */
export function makeSlug(propertyType: string, province: string | null): string {
  const part = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const rand = [...randomBytes(6)].map((b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
  return `${part(propertyType) || "listing"}-${province ? part(province) : "th"}-${rand}`.slice(0, 80);
}
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{4,80}$/;
