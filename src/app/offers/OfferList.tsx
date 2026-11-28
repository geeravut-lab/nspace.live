"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { lbl } from "@/lib/listings/labels";
import { buyerOfferAction } from "@/app/actions/engage";

export type OfferItem = { id: string; type: string; amount: number; counter: number | null; status: string; title: string; slug: string; message: string | null };

export function OfferList({ t, lang, items }: { t: Dict; lang: "th" | "en"; items: OfferItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const baht = (n: number) => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US")}`;
  const run = (id: string, a: "accept_counter" | "withdraw") => start(async () => {
    const r = await buyerOfferAction(id, a);
    if (!r.ok) return setError(errorText(r.code, t));
    setError(null);
    router.refresh();
  });
  if (!items.length) return <p className="card p-8 text-center text-muted" data-testid="of-empty">{t.of_empty}</p>;
  return (
    <div>
      <ul className="space-y-3" data-testid="offer-list">
        {items.map((o) => (
          <li key={o.id} className="card p-4" data-testid="offer" data-status={o.status}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><Link href={`/p/${o.slug}`} className="font-semibold text-primary hover:underline">{o.title}</Link>
                <p className="text-sm text-muted">{lbl(t, "offer_", o.type).split(" (")[0]}</p>
                <p className="mt-1 font-display text-2xl font-bold">{baht(o.amount)}</p></div>
              <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">{t[`of_status_${o.status}` as keyof Dict] as string}</span>
            </div>
            {o.status === "countered" && o.counter != null && <p className="mt-2 text-sm" data-testid="of-counter">{t.of_counter}: <b>{baht(o.counter)}</b></p>}
            <div className="mt-3 flex gap-2">
              {o.status === "countered" && <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending} data-testid="of-accept-counter" onClick={() => run(o.id, "accept_counter")}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.of_accept_counter}</button>}
              {(o.status === "submitted" || o.status === "countered") && <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="of-withdraw" onClick={() => run(o.id, "withdraw")}>{t.of_withdraw}</button>}
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="note" className="mt-3 text-sm text-danger" data-testid="of-error">{error}</p>}
    </div>
  );
}
