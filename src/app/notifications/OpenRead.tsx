"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { markNotificationsReadAction } from "@/app/actions/engage";

/** แจ้งเตือนที่ไม่มีปลายทาง: กดแล้วทำเครื่องหมายว่าอ่านแล้ว */
export function OpenRead({ id, children }: { id: string; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} data-testid="nt-read" className="block min-h-12 w-full text-left hover:bg-surface-2" onClick={() => start(async () => { await markNotificationsReadAction([id]); router.refresh(); })}>
      {children}
    </button>
  );
}
