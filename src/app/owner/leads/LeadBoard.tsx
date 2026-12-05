"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { lbl } from "@/lib/listings/labels";
import { respondOfferAction, updateLeadAction } from "@/app/actions/engage";
import { openDealAction } from "@/app/actions/deals";

export type LeadItem = {
  id: string; stage: string; note: string; buyer: string; title: string; slug: string; chatId: string | null;
  offer: { id: string; type: string; amount: number; status: string; message: string | null } | null;
  /** ค่านายหน้าสำเร็จรูป (13-F) — null = ปิดฟีเจอร์ */
  deal: { existing: { id: string; status: string } | null; listingId: string; kinds: ("sale" | "rent")[]; hasCommission: boolean } | null;
};
const STAGES = ["new", "contacted", "viewing", "offer", "won", "lost"] as const;

function LeadCard({ t, lang, l }: { t: Dict; lang: "th" | "en"; l: LeadItem }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState(l.note);
  const [counter, setCounter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dealKind, setDealKind] = useState<"sale" | "rent">(l.deal?.kinds[0] ?? "sale");
  const baht = (n: number) => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US")}`;
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) => start(async () => {
    const r = await fn();
    if (!r.ok) return setError(errorText(r.code, t));
    setError(null);
    router.refresh();
  });
  return (
    <li className="card p-3" data-testid="lead" data-stage={l.stage}>
      <p className="font-medium">{l.buyer}</p>
      <Link href={`/p/${l.slug}`} className="block truncate text-sm text-primary hover:underline">{l.title}</Link>
      {l.offer && (
        <div className="mt-2 rounded-xl bg-gold-light/40 p-2 text-sm" data-testid="lead-offer">
          <p>{lbl(t, "offer_", l.offer.type).split(" (")[0]}: <b>{baht(l.offer.amount)}</b> · {t[`of_status_${l.offer.status}` as keyof Dict] as string}</p>
          {l.offer.message && <p className="text-muted">{l.offer.message}</p>}
          {l.offer.status === "submitted" && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <button type="button" className="btn btn-primary min-h-9 px-3 text-xs" disabled={pending} data-testid="offer-accept" onClick={() => run(() => respondOfferAction(l.offer!.id, "accepted"))}>{t.of_accept}</button>
              <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="offer-reject" onClick={() => run(() => respondOfferAction(l.offer!.id, "rejected"))}>{t.of_reject}</button>
              <input inputMode="numeric" value={counter} onChange={(e) => setCounter(e.target.value)} placeholder={t.of_counter_amount} aria-label={t.of_counter_amount} className="field min-h-9 w-32 text-xs" data-testid="offer-counter-input" />
              <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending || !counter} data-testid="offer-counter" onClick={() => run(() => respondOfferAction(l.offer!.id, "countered", Number(counter.replace(/,/g, ""))))}>{t.of_counter_btn}</button>
            </div>
          )}
        </div>
      )}
      <label className="mt-2 block text-xs font-medium">{t.ld_note}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="field mt-1 text-sm" data-testid="lead-note" />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select value={l.stage} onChange={(e) => run(() => updateLeadAction(l.id, e.target.value, note))} className="field min-h-9 w-auto text-xs" aria-label={t.ld_title} data-testid="lead-stage" disabled={pending}>
          {STAGES.map((s) => <option key={s} value={s}>{t[`ld_stage_${s}` as const]}</option>)}
        </select>
        <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="lead-save" onClick={() => run(() => updateLeadAction(l.id, l.stage, note))}>{pending && <span className="ns-spinner size-3.5" aria-hidden />}{t.ld_save}</button>
        {l.chatId && <Link href={`/messages/${l.chatId}`} className="text-xs font-medium text-primary hover:underline">{t.ld_open_chat}</Link>}
      </div>
      {l.deal && (
        <div className="mt-2 rounded-xl border border-line p-2 text-xs" data-testid="lead-deal">
          {l.deal.existing ? (
            <Link href={`/deals/${l.deal.existing.id}`} className="font-medium text-primary hover:underline" data-testid="lead-deal-link">{t.dl_lead_deal}: {t[`dl_st_${l.deal.existing.status}` as keyof Dict] as string}</Link>
          ) : !l.deal.hasCommission || l.deal.kinds.length === 0 ? (
            <Link href={`/owner/${l.deal.listingId}/edit`} className="font-medium text-primary hover:underline" data-testid="lead-deal-setup">{t.dl_open_need}</Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {l.deal.kinds.length > 1 && (
                <select className="field min-h-9 w-auto text-xs" value={dealKind} onChange={(e) => setDealKind(e.target.value as "sale" | "rent")} aria-label={t.dl_open_deal} disabled={pending} data-testid="lead-deal-kind">
                  {l.deal.kinds.map((k) => <option key={k} value={k}>{t[`dl_dealkind_${k}` as keyof Dict] as string}</option>)}
                </select>
              )}
              <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="lead-deal-open"
                onClick={() => start(async () => {
                  const r = await openDealAction({ leadId: l.id, kind: l.deal!.kinds.length > 1 ? dealKind : l.deal!.kinds[0] });
                  if (!r.ok) return setError(errorText(r.code, t));
                  router.push(`/deals/${r.id}`);
                })}>
                {pending && <span className="ns-spinner size-3.5" aria-hidden />}{t.dl_open_deal}
              </button>
            </div>
          )}
        </div>
      )}
      {error && <p role="note" className="mt-2 text-xs text-danger" data-testid="lead-error">{error}</p>}
    </li>
  );
}

export function LeadBoard({ t, lang, items }: { t: Dict; lang: "th" | "en"; items: LeadItem[] }) {
  if (!items.length) return <p className="card p-8 text-center text-muted" data-testid="ld-empty">{t.ld_empty}</p>;
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" data-testid="lead-board">
      {STAGES.map((s) => {
        const col = items.filter((i) => i.stage === s);
        return (
          <section key={s} aria-label={t[`ld_stage_${s}` as const]} data-testid={`col-${s}`}>
            <h2 className="mb-2 flex items-center justify-between text-sm font-semibold">{t[`ld_stage_${s}` as const]}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{col.length}</span></h2>
            <ul className="space-y-3">{col.map((l) => <LeadCard key={l.id} t={t} lang={lang} l={l} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
