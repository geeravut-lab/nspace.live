"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star, Video, MapPin } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { cancelViewingAction, closeViewingAction, respondViewingAction, submitReviewAction } from "@/app/actions/engage";

export type ViewingItem = {
  id: string; kind: "onsite" | "video"; startsAt: string; status: "requested" | "confirmed" | "declined" | "cancelled" | "completed" | "no_show";
  note: string | null; videoUrl: string | null; role: "owner" | "buyer"; other: string; title: string; slug: string; reviewed: boolean;
};

function Card({ t, lang, v, now }: { t: Dict; lang: "th" | "en"; v: ViewingItem; now: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [video, setVideo] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const past = new Date(v.startsAt).getTime() < now;
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(errorText(r.code, t));
      setError(null);
      router.refresh();
    });
  const when = new Date(v.startsAt).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "full", timeStyle: "short" });
  const status = t[`vw_status_${v.status}` as const];
  return (
    <li className="card p-4" data-testid="viewing" data-status={v.status} data-role={v.role}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/p/${v.slug}`} className="font-semibold text-primary hover:underline">{v.title}</Link>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">{v.kind === "video" ? <Video aria-hidden className="size-4" /> : <MapPin aria-hidden className="size-4" />}{v.kind === "video" ? t.ct_view_video : t.ct_view_onsite} · {v.other}</p>
          <p className="mt-1 text-sm font-medium">{when}</p>
          {v.note && <p className="mt-1 text-sm text-muted">{v.note}</p>}
        </div>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary" data-testid="viewing-status">{status}</span>
      </div>
      {v.status === "confirmed" && v.kind === "video" && v.videoUrl && (
        <a href={v.videoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline mt-3 min-h-10 text-sm">{t.vw_join}</a>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        {v.role === "owner" && v.status === "requested" && (
          <>
            {v.kind === "video" && (
              <label className="block min-w-48 flex-1 text-xs font-medium">{t.vw_video_url}<input value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://meet.example.com/…" className="field mt-1" data-testid="vw-video-url" /></label>
            )}
            <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending} data-testid="vw-confirm" onClick={() => run(() => respondViewingAction(v.id, "confirmed", video))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.vw_confirm}</button>
            <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="vw-decline" onClick={() => run(() => respondViewingAction(v.id, "declined"))}>{t.vw_decline}</button>
          </>
        )}
        {(v.status === "requested" || v.status === "confirmed") && !past && (
          <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="vw-cancel" onClick={() => run(() => cancelViewingAction(v.id))}>{t.vw_cancel}</button>
        )}
        {v.role === "owner" && v.status === "confirmed" && past && (
          <>
            <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending} data-testid="vw-complete" onClick={() => run(() => closeViewingAction(v.id, "completed"))}>{t.vw_done}</button>
            <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="vw-noshow" onClick={() => run(() => closeViewingAction(v.id, "no_show"))}>{t.vw_noshow}</button>
          </>
        )}
      </div>
      {v.role === "buyer" && v.status === "completed" && (
        v.reviewed ? <p className="mt-3 text-sm text-success" data-testid="vw-reviewed">{t.vw_review_done}</p> : (
          <div className="mt-3 rounded-2xl border border-line p-3" data-testid="review-form">
            <p className="text-sm font-medium">{t.vw_review}</p>
            <div className="mt-2 flex gap-1" role="radiogroup" aria-label={t.vw_review_rating}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}`} data-nobusy="true" onClick={() => setRating(n)} className="grid size-11 place-items-center rounded-full" data-testid={`star-${n}`}>
                  <Star aria-hidden className={`size-6 ${n <= rating ? "fill-gold text-gold" : "text-muted"}`} />
                </button>
              ))}
            </div>
            <label className="mt-2 block text-xs font-medium">{t.vw_review_comment}<textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2} className="field mt-1" data-testid="review-comment" /></label>
            <button type="button" className="btn btn-primary mt-2 min-h-10 text-sm" disabled={pending} data-testid="review-submit" onClick={() => run(() => submitReviewAction({ viewingId: v.id, rating, comment }))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.vw_review_submit}</button>
          </div>
        )
      )}
      {error && <p role="note" className="mt-2 text-sm text-danger" data-testid="vw-error">{error}</p>}
    </li>
  );
}

export function ViewingList({ t, lang, items, now }: { t: Dict; lang: "th" | "en"; items: ViewingItem[]; now: number }) {
  const upcoming = items.filter((i) => ["requested", "confirmed"].includes(i.status) && new Date(i.startsAt).getTime() >= now - 86_400_000);
  const owner = items.filter((i) => i.role === "owner");
  const buyer = items.filter((i) => i.role === "buyer");
  if (!items.length) return <p className="card p-8 text-center text-muted" data-testid="vw-empty">{t.vw_empty}</p>;
  return (
    <div className="space-y-8" data-testid="viewing-list">
      {upcoming.length > 0 && (
        <section><h2 className="font-semibold">{t.vw_upcoming}</h2>
          <ol className="mt-3 space-y-1 text-sm" data-testid="calendar">
            {upcoming.map((u) => <li key={u.id} className="flex gap-3 border-l-2 border-gold pl-3"><time className="w-40 shrink-0 text-muted" dateTime={u.startsAt}>{new Date(u.startsAt).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</time><span className="truncate">{u.title}</span></li>)}
          </ol>
        </section>
      )}
      {owner.length > 0 && <section><h2 className="font-semibold">{t.vw_as_owner}</h2><ul className="mt-3 space-y-3">{owner.map((v) => <Card key={v.id} t={t} lang={lang} v={v} now={now} />)}</ul></section>}
      {buyer.length > 0 && <section><h2 className="font-semibold">{t.vw_as_buyer}</h2><ul className="mt-3 space-y-3">{buyer.map((v) => <Card key={v.id} t={t} lang={lang} v={v} now={now} />)}</ul></section>}
    </div>
  );
}
