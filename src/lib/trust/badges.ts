// ป้ายความน่าเชื่อถือของประกาศ — ฟังก์ชันบริสุทธิ์ (คำนวณจากข้อมูลที่ "ผ่านการตรวจจริง" เท่านั้น)
export const LISTING_FRESH_DAYS = 90;
export type TrustInput = {
  ownerIdentityVerifiedAt: string | null;
  ownerAgentVerifiedAt: string | null;
  titleVerifiedAt: string | null;
  lastConfirmedAt: string | null;
  shortStayLicenseVerified: boolean;
  now?: number;
};
export type TrustBadges = { identity: boolean; agent: boolean; title: string | null; fresh: boolean; license: boolean; level: 0 | 1 | 2 | 3 };

export function trustBadges(i: TrustInput): TrustBadges {
  const now = i.now ?? Date.now();
  const fresh = i.lastConfirmedAt != null && now - new Date(i.lastConfirmedAt).getTime() <= LISTING_FRESH_DAYS * 86_400_000;
  const identity = Boolean(i.ownerIdentityVerifiedAt);
  const agent = Boolean(i.ownerAgentVerifiedAt);
  const title = i.titleVerifiedAt ? i.titleVerifiedAt : null;
  const n = Number(identity || agent) + Number(Boolean(title)) + Number(fresh);
  return { identity, agent, title, fresh, license: i.shortStayLicenseVerified, level: Math.min(3, n) as 0 | 1 | 2 | 3 };
}

/** คำเตือนมาตรฐานจากทางการ (กรมที่ดิน) — แสดงใกล้ปุ่มติดต่อ/ชำระเงินทุกจุด */
export const OFFICIAL_WARNING = { site: "dol.go.th", phone: "02-141-5555" } as const;
