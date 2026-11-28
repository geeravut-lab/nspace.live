"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { startPlanAction } from "@/app/actions/pay";

export function PlanButtons({ t, plan, signedIn }: { t: Dict; plan: string; signedIn: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mt-4">
      <button type="button" disabled={pending} className="btn btn-primary min-h-11" data-testid={`plan-buy-${plan}`}
        onClick={() => { if (!signedIn) return router.push("/login?next=/plans"); start(async () => { const r = await startPlanAction(plan); if (r.ok && r.paymentId) router.push(`/pay/${r.paymentId}`); else if (!r.ok) setErr(errorText(r.code, t)); }); }}>
        {pending && <span className="ns-spinner size-4" aria-hidden />}{t.plan_buy}
      </button>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}
