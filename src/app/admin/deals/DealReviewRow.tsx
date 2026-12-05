"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { reviewDealAction } from "@/app/actions/deals";

export function DealReviewRow({ t, id, preview }: { t: Dict; id: string; preview: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const go = (decision: "approve" | "return") => start(async () => {
    const r = await reviewDealAction(id, decision, note);
    if (!r.ok) return setErr(errorText(r.code, t));
    setErr(null);
    router.refresh();
  });
  return (
    <div className="mt-3 space-y-2" data-testid="deal-review">
      <p className="rounded-xl bg-surface-2 p-2 text-sm tabular-nums" data-testid="deal-preview">{preview}</p>
      <label className="block text-sm font-medium">{t.dl_adm_note}
        <input className="field mt-1" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} data-testid="deal-review-note" disabled={pending} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary min-h-10" disabled={pending} data-testid="deal-approve" onClick={() => go("approve")}>
          {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_adm_approve}
        </button>
        <button type="button" className="btn btn-outline min-h-10" disabled={pending || note.trim().length < 3} data-testid="deal-return" onClick={() => go("return")}>
          {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_adm_return}
        </button>
      </div>
      {err && <p role="alert" className="text-sm text-danger" data-testid="deal-review-err">{err}</p>}
    </div>
  );
}
