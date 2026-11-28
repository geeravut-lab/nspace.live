"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { bookConsultationAction, reviewConsultationAction } from "@/app/actions/experts";

export function BookForm({ t, expertId, mode }: { t: Dict; expertId: string; mode: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [when, setWhen] = useState("");
  const [m, setM] = useState(mode === "onsite" ? "onsite" : "online");
  return (
    <form className="grid gap-3 sm:grid-cols-2" data-testid="book-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setErr(null); const r = await bookConsultationAction({ expertId, mode: m, startsAt: new Date(when).toISOString() }); if (!r.ok) setErr(errorText(r.code, t)); else if (r.paymentId) router.push(`/pay/${r.paymentId}`); else router.push("/expert"); }); }}>
      <label className="text-xs font-medium">{t.ex_when}<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="field mt-1" data-testid="book-when" required /></label>
      <label className="text-xs font-medium">{t.ex_mode}<select value={m} onChange={(e) => setM(e.target.value)} className="field mt-1" data-testid="book-mode">{mode !== "onsite" && <option value="online">{t.ex_mode_online}</option>}{mode !== "online" && <option value="onsite">{t.ex_mode_onsite}</option>}</select></label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="book-submit">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ex_book_go}</button>
        {err && <p role="alert" className="mt-2 text-sm text-danger" data-testid="book-err">{err}</p>}
      </div>
    </form>
  );
}

export function ReviewBox({ t, id }: { t: Dict; id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="card mt-4 grid gap-3 p-5" data-testid="expert-review" onSubmit={(e) => { e.preventDefault(); start(async () => { setErr(null); const r = await reviewConsultationAction(id, rating, comment); if (r.ok) router.refresh(); else setErr(errorText(r.code, t)); }); }}>
      <h2 className="font-semibold">{t.ex_review}</h2>
      <label className="text-xs font-medium">{t.rv_rating}<select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="field mt-1 w-28" data-testid="expert-rating-select">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select></label>
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={600} rows={2} className="field" aria-label={t.ex_review} data-testid="expert-comment" />
      <button type="submit" disabled={pending} className="btn btn-primary min-h-11 w-fit" data-testid="expert-review-send">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ex_review_send}</button>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </form>
  );
}
