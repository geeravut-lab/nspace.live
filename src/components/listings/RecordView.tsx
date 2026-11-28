"use client";

import { useEffect } from "react";
import { pushRecent } from "@/lib/client-store";
import { recordViewAction } from "@/app/actions/engage";

/** บันทึก "ดูล่าสุด" ในเบราว์เซอร์ผู้ใช้เอง + นับเข้าชม 1 ครั้งต่อทรัพย์ต่อวันต่อเบราว์เซอร์ (ไม่เก็บตัวตนผู้ชม) */
export function RecordView({ id }: { id: string }) {
  useEffect(() => {
    pushRecent(id);
    try {
      const key = `ns_viewed_${id}`;
      const day = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(key) !== day) {
        localStorage.setItem(key, day);
        void recordViewAction(id);
      }
    } catch {
      void recordViewAction(id);
    }
  }, [id]);
  return null;
}
