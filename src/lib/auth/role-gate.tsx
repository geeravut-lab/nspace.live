import "server-only";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getProfile } from "./profile";
import { isStaffUser } from "@/lib/listings/server";
import { PageHeader } from "@/components/PageHeader";
import type { Role } from "./roles";
import type { User } from "@supabase/supabase-js";

/** บทบาทที่ใช้หน้าจัดการทรัพย์ของเจ้าของ/นายหน้า */
export const LISTER_ROLES: readonly Role[] = ["owner", "agent"];

/**
 * เมนูถูกซ่อนตามบทบาท แต่ "ซ่อนไม่ใช่ปิดฟีเจอร์" — หน้าต้องตรวจที่ server เอง
 * ตรวจจาก "บทบาทที่มี" (ไม่ใช่เฉพาะที่ active) เพื่อให้ผู้ใช้หลายบทบาทเปิดลิงก์ตรงได้; ทีมงาน/แอดมินผ่านเสมอ
 */
export async function lacksRole(user: User, allowed: readonly Role[]): Promise<boolean> {
  const profile = await getProfile();
  if ((profile?.roles ?? []).some((r) => (allowed as readonly string[]).includes(r))) return false;
  return !(await isStaffUser(user.id));
}

export async function RoleRequired() {
  const { t } = await getT();
  return (
    <div data-testid="role-required">
      <PageHeader title={t.roleRequiredTitle} desc={t.roleRequiredDesc} />
      <Link href="/account" className="btn btn-primary">{t.roleRequiredBtn}</Link>
    </div>
  );
}
