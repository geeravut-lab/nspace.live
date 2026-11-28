// สถานะประกาศและการเปลี่ยนสถานะ — ฟังก์ชันบริสุทธิ์ (บังคับใช้ที่ server action ทุกจุด)
import type { ListingStatus } from "./constants";

export type Actor = "owner" | "staff";

const OWNER: Record<ListingStatus, readonly ListingStatus[]> = {
  draft: ["pending_review"],
  pending_review: ["draft"],
  rejected: ["pending_review", "draft"],
  published: ["reserved", "sold", "rented", "archived"],
  reserved: ["published", "sold", "rented", "archived"],
  sold: ["archived"],
  rented: ["published", "archived"],
  archived: ["draft"],
  expired: ["pending_review", "archived"],
};

const STAFF_EXTRA: Partial<Record<ListingStatus, readonly ListingStatus[]>> = {
  draft: ["published"],
  pending_review: ["published", "rejected"],
  published: ["rejected"],
  expired: ["published"],
  archived: ["published"],
  sold: ["published"],
  rented: ["published"],
};

export function canTransition(actor: Actor, from: ListingStatus, to: ListingStatus): boolean {
  if (from === to) return false;
  if (OWNER[from]?.includes(to)) return true;
  return actor === "staff" && Boolean(STAFF_EXTRA[from]?.includes(to));
}

export function nextStatuses(actor: Actor, from: ListingStatus): ListingStatus[] {
  const all = new Set<ListingStatus>(OWNER[from] ?? []);
  if (actor === "staff") for (const s of STAFF_EXTRA[from] ?? []) all.add(s);
  return [...all];
}

/** เจ้าของลบ (soft delete) ได้เมื่อไม่ได้เผยแพร่อยู่ — ต้องถอด/เก็บเข้าคลังก่อน; ทีมงานลบได้ทุกสถานะ */
export function canSoftDelete(actor: Actor, status: ListingStatus): boolean {
  if (actor === "staff") return true;
  return status !== "published" && status !== "reserved";
}

/** สถานะที่เจ้าของแก้ไขเนื้อหาได้ */
export function ownerCanEdit(status: ListingStatus): boolean {
  return status !== "pending_review";
}

export const SOFT_DELETE_RETENTION_DAYS = 90;
