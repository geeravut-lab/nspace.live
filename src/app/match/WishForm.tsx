"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { PROPERTY_TYPES } from "@/lib/listings/constants";
import { PROVINCES } from "@/lib/geo/provinces";
import { lbl } from "@/lib/listings/labels";
import { deleteWishAction, respondReverseOfferAction, saveWishAction } from "@/app/actions/reverse";

export type Wish = { enabled: boolean; mode: "buy" | "rent"; provinces: string[]; propertyTypes: string[]; maxPrice: string; minBedrooms: string; minMatch: string };
export type Inbox = { id: string; slug: string; title: string }[];

export function WishForm({ t, lang, initial, hasWish, inbox }: { t: Dict; lang: "th" | "en"; initial: Wish; hasWish: boolean; inbox: Inbox }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [w, setW] = useState<Wish>(initial);
  const [consent, setConsent] = useState(initial.enabled);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/,/g, "")));
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>, okText: string) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
    setMsg({ kind: "ok", text: okText });
    router.refresh();
  });
  return (
    <section className="mt-10 space-y-5" data-testid="wish-section">
      <div><h2 className="gold-rule font-display text-2xl font-semibold">{t.rm_title}</h2><p className="mt-3 text-sm text-muted">{t.rm_desc}</p></div>
      <form onSubmit={(e) => { e.preventDefault(); run(() => saveWishAction({ enabled: w.enabled, mode: w.mode, provinces: w.provinces, propertyTypes: w.propertyTypes, maxPrice: num(w.maxPrice), minBedrooms: num(w.minBedrooms), minMatch: num(w.minMatch), consent }), t.match_saved); }} className="card space-y-4 p-5 md:p-6" data-testid="wish-form">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" checked={w.enabled} onChange={(e) => setW({ ...w, enabled: e.target.checked })} className="size-5 accent-[var(--color-primary)]" data-testid="wish-enabled" />{t.rm_enable}</label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t.rm_mode}
            <select value={w.mode} onChange={(e) => setW({ ...w, mode: e.target.value as "buy" | "rent" })} className="field mt-1" data-testid="wish-mode"><option value="buy">{t.rm_mode_buy}</option><option value="rent">{t.rm_mode_rent}</option></select>
          </label>
          <label className="block text-sm font-medium">{t.rm_max_price}<input inputMode="numeric" value={w.maxPrice} onChange={(e) => setW({ ...w, maxPrice: e.target.value })} className="field mt-1" data-testid="wish-max" /></label>
          <label className="block text-sm font-medium">{t.rm_min_beds}<input inputMode="numeric" value={w.minBedrooms} onChange={(e) => setW({ ...w, minBedrooms: e.target.value })} className="field mt-1" data-testid="wish-beds" /></label>
          <label className="block text-sm font-medium">{t.rm_min_match}<input inputMode="numeric" value={w.minMatch} onChange={(e) => setW({ ...w, minMatch: e.target.value })} className="field mt-1" data-testid="wish-minmatch" /></label>
        </div>
        <label className="block text-sm font-medium">{t.rm_provinces}
          <select multiple size={6} value={w.provinces} onChange={(e) => setW({ ...w, provinces: Array.from(e.target.selectedOptions).map((o) => o.value) })} className="field mt-1" data-testid="wish-provinces">
            {PROVINCES.map((p) => <option key={p.key} value={p.key}>{p[lang]}</option>)}
          </select>
        </label>
        <fieldset><legend className="text-sm font-medium">{t.rm_types}</legend>
          <div className="mt-2 flex flex-wrap gap-2">{PROPERTY_TYPES.map((x) => (
            <label key={x} className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3 text-sm ${w.propertyTypes.includes(x) ? "border-primary bg-primary-soft text-primary" : "border-line"}`}>
              <input type="checkbox" className="sr-only" checked={w.propertyTypes.includes(x)} onChange={(e) => setW({ ...w, propertyTypes: e.target.checked ? [...w.propertyTypes, x] : w.propertyTypes.filter((y) => y !== x) })} data-testid={`wish-type-${x}`} />{lbl(t, "type_", x)}
            </label>))}</div>
        </fieldset>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" data-testid="wish-consent" /><span>{t.rm_consent}</span></label>
        {msg && <p role="note" className={`text-sm ${msg.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={msg.kind === "ok" ? "wish-ok" : "wish-err"}>{msg.text}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="wish-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.rm_save}</button>
          {hasWish && <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="wish-delete" onClick={() => run(deleteWishAction, t.match_saved)}>{t.rm_delete}</button>}
        </div>
      </form>
      <div>
        <h3 className="font-semibold">{t.rm_inbox}</h3>
        {inbox.length === 0 ? <p className="mt-3 text-sm text-muted" data-testid="rm-inbox-empty">{t.rm_inbox_empty}</p> : (
          <ul className="mt-3 space-y-2" data-testid="rm-inbox">{inbox.map((i) => (
            <li key={i.id} className="card flex flex-wrap items-center justify-between gap-2 p-3" data-testid="rm-inbox-item">
              <span className="min-w-0 truncate font-medium">{i.title}</span>
              <span className="flex flex-wrap gap-2">
                <Link href={`/p/${i.slug}`} className="btn btn-primary min-h-9 px-3 text-xs">{t.rm_view}</Link>
                <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="rm-dismiss" onClick={() => run(() => respondReverseOfferAction(i.id, "dismiss"), t.match_saved)}>{t.rm_dismiss}</button>
                <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="rm-block" onClick={() => run(() => respondReverseOfferAction(i.id, "block"), t.match_saved)}>{t.rm_block}</button>
              </span>
            </li>))}</ul>
        )}
      </div>
    </section>
  );
}
