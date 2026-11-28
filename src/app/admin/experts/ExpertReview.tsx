"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { reviewExpertAction } from "@/app/actions/experts";

export function ExpertReview({ t, userId }: { t: Dict; userId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (d: "approved" | "rejected") => start(async () => { setErr(null); const r = await reviewExpertAction(userId, d); if (r.ok) router.refresh(); else setErr(errorText(r.code, t)); });
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={pending} onClick={() => go("approved")} className="btn btn-primary min-h-10 text-sm" data-testid="expert-approve">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.pay_approve}</button>
      <button type="button" disabled={pending} onClick={() => go("rejected")} className="btn btn-outline min-h-10 text-sm" data-testid="expert-reject">{t.pay_reject}</button>
      {err && <p role="alert" className="w-full text-sm text-danger">{err}</p>}
    </div>
  );
}
