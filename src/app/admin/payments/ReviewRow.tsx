"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { reviewPaymentAction } from "@/app/actions/admin-pay";

export function ReviewRow({ t, id }: { t: Dict; id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const go = (d: "approved" | "rejected") => start(async () => { setErr(null); const r = await reviewPaymentAction(id, d, note); if (r.ok) router.refresh(); else setErr(errorText(r.code, t)); });
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-xs">{t.pay_review_note}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="field mt-1 w-64" data-testid="pay-note" /></label>
      <button type="button" disabled={pending} onClick={() => go("approved")} className="btn btn-primary min-h-10 text-sm" data-testid="pay-approve">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.pay_approve}</button>
      <button type="button" disabled={pending} onClick={() => go("rejected")} className="btn btn-outline min-h-10 text-sm" data-testid="pay-reject">{t.pay_reject}</button>
      {err && <p role="alert" className="w-full text-sm text-danger">{err}</p>}
    </div>
  );
}
