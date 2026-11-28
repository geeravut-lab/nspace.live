"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const FREE = ["/welcome", "/terms", "/privacy", "/sso/callback", "/login", "/install", "/auth", "/forgot-password", "/reset-password"];

/** ผู้ใช้ที่ล็อกอินแล้วแต่ยังไม่เลือกบทบาท → พาไป /welcome (หน้าเลือกบทบาทเป็นหน้าปกติของแอป ปิดแท็บแล้วกลับมาก็เจออีก) */
export function RoleGate({ needsRole }: { needsRole: boolean }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  useEffect(() => {
    if (!needsRole) return;
    if (FREE.some((p) => pathname === p || pathname.startsWith(p + "/"))) return;
    router.replace(`/welcome?next=${encodeURIComponent(pathname)}`);
  }, [needsRole, pathname, router]);
  return null;
}
