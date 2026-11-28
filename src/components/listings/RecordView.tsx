"use client";

import { useEffect } from "react";
import { pushRecent } from "@/lib/client-store";

/** บันทึก "ดูล่าสุด" ในเบราว์เซอร์ของผู้ใช้เอง (ไม่ส่งไปเซิร์ฟเวอร์) */
export function RecordView({ id }: { id: string }) {
  useEffect(() => pushRecent(id), [id]);
  return null;
}
