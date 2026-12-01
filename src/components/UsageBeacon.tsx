"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { NAV, activeKey } from "@/config/nav";
import { trackNav, trackTool } from "@/lib/usage/client";
import { isToolKey } from "@/lib/usage/keys";

/** บันทึกว่าผู้ใช้เปิดเมนูไหน (เปลี่ยนหน้า 1 ครั้ง = 1 ครั้ง) — ไม่เก็บ URL/คำค้น/เนื้อหา เก็บแค่ "คีย์เมนู" */
export function UsageBeacon() {
  const pathname = usePathname() ?? "/";
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (pathname.startsWith("/embed/") || pathname.startsWith("/admin")) return;
    const key = activeKey(pathname, NAV.filter((i) => !i.adminOnly));
    if (!key || last.current === pathname) return;
    last.current = pathname;
    trackNav(key);
  }, [pathname]);
  // เครื่องมือที่ผู้ใช้กดใช้จริง: องค์ประกอบใดมี data-track-tool="<คีย์>" แล้วถูกกด → บันทึก (คีย์ต้องอยู่ในรายการอนุญาต)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-track-tool]");
      const key = el?.getAttribute("data-track-tool");
      if (isToolKey(key)) trackTool(key);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
