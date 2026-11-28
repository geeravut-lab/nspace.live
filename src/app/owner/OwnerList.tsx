"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Undo2, Eye, CheckCircle2 } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { CardData } from "@/lib/listings/types";
import { lbl, units } from "@/lib/listings/labels";
import { pickDisplayOffer, priceLabel } from "@/lib/listings/format";
import { BoostActions } from "./BoostActions";
import { confirmAvailableAction, deleteListingAction, restoreListingAction, transitionListingAction } from "@/app/actions/listings";
import { provinceName } from "@/lib/geo/provinces";

export type OwnerItem = { card: CardData; deletedAt: string | null; reviewNote: string | null; lastConfirmedAt: string | null; offMarket: boolean };

const TABS = ["all", "live", "draft", "pending", "trash"] as const;

export function OwnerList({ t, lang, items, tab, canList }: { t: Dict; lang: "th" | "en"; items: OwnerItem[]; tab: string; canList: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = items.filter((i) => {
    const s = i.card.status;
    if (tab === "trash") return Boolean(i.deletedAt);
    if (i.deletedAt) return false;
    if (tab === "live") return ["published", "reserved", "sold", "rented"].includes(s);
    if (tab === "draft") return s === "draft" || s === "rejected" || s === "archived" || s === "expired";
    if (tab === "pending") return s === "pending_review";
    return true;
  });
  const count = (k: string) => items.filter((i) => (k === "trash" ? i.deletedAt : !i.deletedAt && (k === "all" || (k === "live" && ["published", "reserved", "sold", "rented"].includes(i.card.status)) || (k === "draft" && ["draft", "rejected", "archived", "expired"].includes(i.card.status)) || (k === "pending" && i.card.status === "pending_review")))).length;
  const tabLabel: Record<string, string> = { all: t.own_tab_all, live: t.own_tab_live, draft: t.own_tab_draft, pending: t.own_tab_pending, trash: t.own_tab_trash };

  const run = (id: string, fn: () => Promise<{ ok: boolean; code?: string }>) => {
    setBusyId(id);
    start(async () => {
      const r = await fn();
      setBusyId(null);
      setError(r.ok ? null : (r.code ?? "err_unknown"));
      if (r.ok) router.refresh();
    });
  };

  const btn = "btn btn-ghost min-h-10 px-3 text-sm";
  return (
    <div>
      <div role="tablist" className="no-scrollbar mb-5 flex gap-2 overflow-x-auto" aria-label={t.own_title}>
        {TABS.map((k) => (
          <Link key={k} role="tab" aria-selected={tab === k} href={`/owner?tab=${k}`} data-testid={`tab-${k}`} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ${tab === k ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}>
            {tabLabel[k]} <span className="rounded-full bg-black/10 px-2 text-xs">{count(k)}</span>
          </Link>
        ))}
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="owner-error">{errorText(error, t)}</p>}
      {visible.length === 0 ? (
        <p className="card p-8 text-center text-muted" data-testid="owner-empty">{tab === "trash" ? t.own_empty_trash : t.own_empty}</p>
      ) : (
        <ul className="space-y-3" data-testid="owner-list">
          {visible.map(({ card: c, deletedAt, reviewNote, lastConfirmedAt, offMarket }) => {
            const offer = pickDisplayOffer(c.offers);
            const live = c.status === "published" || c.status === "reserved";
            const closed = c.status === "sold" || c.status === "rented";
            const busy = pending && busyId === c.id;
            return (
              <li key={c.id} className="card p-4" data-testid="owner-item" data-status={c.status} data-slug={c.slug}>
                <div className="flex gap-4">
                  <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-navy md:size-24">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.cover ? <img src={c.cover} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs text-on-navy-muted">{lbl(t, "type_", c.property_type)}</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary" data-testid="item-status">{lbl(t, "status_", c.status)}</span>
                      <span className="text-xs text-muted">{lbl(t, "type_", c.property_type)} · {lbl(t, "source_", c.source_type)}</span>
                    </div>
                    <p className="mt-1 truncate font-semibold">{c.title || t.own_unsaved_title}</p>
                    <p className="text-sm text-muted">{[c.district, provinceName(c.province, lang)].filter(Boolean).join(", ")}{offer ? ` · ${priceLabel(offer, lang, units(t))}` : ""}</p>
                    {live && lastConfirmedAt && <p className="text-xs text-muted">{t.own_last_confirmed}: {new Date(lastConfirmedAt).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB")}</p>}
                    {c.status === "rejected" && reviewNote && <p className="mt-1 text-sm text-danger" data-testid="item-reason">{t.own_rejected_reason}: {reviewNote}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {deletedAt ? (
                    <button type="button" disabled={busy} className={btn} data-testid="restore" onClick={() => run(c.id, () => restoreListingAction(c.id))}><Undo2 aria-hidden className="size-4" />{t.own_restore}</button>
                  ) : (
                    <>
                      {canList && <Link href={`/owner/${c.id}/edit`} className={btn} data-testid="edit"><Pencil aria-hidden className="size-4" />{t.own_edit}</Link>}
                      <Link href={`/p/${c.slug}`} className={btn}><Eye aria-hidden className="size-4" />{t.own_view}</Link>
                      {live && <button type="button" disabled={busy} className={btn} data-testid="confirm-available" onClick={() => run(c.id, () => confirmAvailableAction(c.id))}><CheckCircle2 aria-hidden className="size-4" />{t.own_confirm_avail}</button>}
                      {c.status === "published" && (
                        <>
                          <button type="button" disabled={busy} className={btn} data-testid="mark-reserved" onClick={() => run(c.id, () => transitionListingAction(c.id, "reserved"))}>{t.own_mark_reserved}</button>
                          <button type="button" disabled={busy} className={btn} data-testid="mark-sold" onClick={() => run(c.id, () => transitionListingAction(c.id, "sold"))}>{t.own_mark_sold}</button>
                          <button type="button" disabled={busy} className={btn} data-testid="mark-rented" onClick={() => run(c.id, () => transitionListingAction(c.id, "rented"))}>{t.own_mark_rented}</button>
                        </>
                      )}
                      {(c.status === "reserved" || c.status === "rented") && <button type="button" disabled={busy} className={btn} data-testid="republish" onClick={() => run(c.id, () => transitionListingAction(c.id, "published"))}>{t.own_republish}</button>}
                      {(live || closed) && <button type="button" disabled={busy} className={btn} data-testid="archive" onClick={() => run(c.id, () => transitionListingAction(c.id, "archived"))}>{t.own_archive}</button>}
                      {c.status === "published" && <BoostActions t={t} listingId={c.id} featured={Boolean(c.featured)} offMarket={offMarket} />}
                      {c.status === "published" && <Link href={`/contracts/new?listing=${c.id}`} className={btn} data-testid="new-contract">{t.ct_new}</Link>}
                      {c.status !== "published" && c.status !== "reserved" && (
                        <button type="button" disabled={busy} className={`${btn} text-danger`} data-testid="delete" onClick={() => { if (confirm(t.own_confirm_delete)) run(c.id, () => deleteListingAction(c.id)); }}><Trash2 aria-hidden className="size-4" />{t.own_delete}</button>
                      )}
                    </>
                  )}
                  {busy && <span className="ns-spinner self-center text-primary" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
