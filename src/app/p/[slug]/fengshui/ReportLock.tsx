"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, fmt, type Dict } from "@/lib/i18n/dict";
import { buyReportPackAction, startReportAction } from "@/app/actions/pay";

export function ReportLock({ t, listingId, signedIn, price, credits, slug }: { t: Dict; listingId: string; signedIn: boolean; price: string; credits: number; slug: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const need = () => { if (signedIn) return false; router.push(`/login?next=/p/${slug}/fengshui`); return true; };
  return (
    <div className="mt-4 rounded-2xl border border-gold/60 bg-surface-2 p-4" data-testid="report-lock">
      <p className="font-medium">{t.rl_title}</p>
      <p className="mt-1 text-sm text-muted">{t.rl_desc}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={pending} className="btn btn-primary min-h-11" data-testid="report-unlock" onClick={() => { if (need()) return; start(async () => { setErr(null); const r = await startReportAction(listingId); if (!r.ok) setErr(errorText(r.code, t)); else if (r.paymentId) router.push(`/pay/${r.paymentId}`); else router.refresh(); }); }}>
          {pending && <span className="ns-spinner size-4" aria-hidden />}{credits > 0 ? fmt(t.rl_use_credit, { n: credits }) : fmt(t.rl_buy, { price })}
        </button>
        <button type="button" disabled={pending} className="btn btn-outline min-h-11" data-testid="report-pack" onClick={() => { if (need()) return; start(async () => { setErr(null); const r = await buyReportPackAction(); if (!r.ok) setErr(errorText(r.code, t)); else if (r.paymentId) router.push(`/pay/${r.paymentId}`); }); }}>{t.rl_pack}</button>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-danger" data-testid="report-lock-err">{err}</p>}
    </div>
  );
}
