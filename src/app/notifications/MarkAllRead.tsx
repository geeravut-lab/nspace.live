"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { markNotificationsReadAction } from "@/app/actions/engage";

export function MarkAllRead({ t }: { t: Dict }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn-outline mb-4 min-h-10 text-sm" disabled={pending} data-testid="nt-mark-all" onClick={() => start(async () => { await markNotificationsReadAction(); router.refresh(); })}>
      {pending && <span className="ns-spinner size-4" aria-hidden />}{t.nt_mark_all}
    </button>
  );
}
