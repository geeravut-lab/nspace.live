// บทบาทของผู้ใช้ — ฟังก์ชันบริสุทธิ์ (การบังคับจริงอยู่ที่ฐานข้อมูล: RPC set_my_roles / add_my_role / switch_my_active_role)
// ดู docs/SSO-Aivora-Supabase.md หัวข้อ "ถ้าแอปนี้มีหลาย role"

/** เลือกเองได้ — ไม่ให้สิทธิ์เหนือผู้ใช้คนอื่น */
export const SELF_ROLES = ["customer", "owner"] as const;
/** ต้องให้แอดมินตั้ง หรือผ่านการยืนยันก่อน */
export const GRANTED_ROLES = ["agent", "staff"] as const;
export type SelfRole = (typeof SELF_ROLES)[number];

export function isSelfRole(v: unknown): v is SelfRole {
  return typeof v === "string" && (SELF_ROLES as readonly string[]).includes(v);
}

export type RoleChoice = { roles: SelfRole[]; active: SelfRole };

/** ตรวจสิ่งที่ผู้ใช้ส่งมา — คืน null ถ้าไม่ถูกต้อง (ฐานข้อมูลตรวจซ้ำอีกชั้น) */
export function parseRoleChoice(rolesRaw: unknown, activeRaw: unknown): RoleChoice | null {
  if (!Array.isArray(rolesRaw) || rolesRaw.length === 0 || rolesRaw.length > 4) return null;
  // ต้องเป็นบทบาทที่เลือกเองได้ "ทุกรายการ" — มีรายการต้องห้ามแม้ตัวเดียว = ปฏิเสธทั้งคำขอ (ไม่ตัดทิ้งเงียบ ๆ)
  if (!rolesRaw.every(isSelfRole)) return null;
  const roles = [...new Set(rolesRaw)].sort() as SelfRole[];
  const active = activeRaw === undefined || activeRaw === null || activeRaw === "" ? roles[0] : activeRaw;
  if (!isSelfRole(active) || !roles.includes(active)) return null;
  return { roles, active };
}

export function needsRoleSetup(roles: readonly string[] | null | undefined): boolean {
  return !roles || roles.length === 0;
}
