"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { startBoostAction } from "@/app/actions/pay";
import { setOffMarketAction } from "@/app/actions/pay-extra";

const btn = "inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium hover:bg-primary-soft disabled:opacity-60";

export function BoostActions({ t, listingId, featured, offMarket }: { t: Dict; listingId: string; featured: boolean; offMarket: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [code, setCode] = useState("boost_7d");
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="boost-actions">
      <select value={code} onChange={(e) => setCode(e.target.value)} className="field min-h-10 w-auto py-1 text-sm" aria-label={t.boost_pick} data-testid="boost-code"><option value="boost_7d">{t.boost_7d}</option><option value="boost_30d">{t.boost_30d}</option></select>
      <button type="button" disabled={pending} className={btn} data-testid="boost-go" onClick={() => start(async () => { setErr(null); const r = await startBoostAction(listingId, code); if (!r.ok) setErr(errorText(r.code, t)); else if (r.paymentId) router.push(`/pay/${r.paymentId}`); else router.refresh(); })}>
        {pending && <span className="ns-spinner size-4" aria-hidden />}{featured ? t.boost_extend : t.boost_go}
      </button>
      <button type="button" disabled={pending} className={btn} data-testid="offmarket-toggle" aria-pressed={offMarket} onClick={() => start(async () => { setErr(null); const r = await setOffMarketAction(listingId, !offMarket); if (!r.ok) setErr(errorText(r.code, t)); else router.refresh(); })}>
        {offMarket ? t.offm_off : t.offm_on}
      </button>
      {err && <span role="alert" className="w-full text-xs text-danger" data-testid="boost-err">{err}</span>}
    </span>
  );
}
