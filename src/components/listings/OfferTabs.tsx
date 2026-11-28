"use client";

import { useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import type { OfferRow } from "@/lib/listings/types";
import { formatThb, priceLabel } from "@/lib/listings/format";
import { lbl, units } from "@/lib/listings/labels";
import { fmt } from "@/lib/i18n/dict";

type Offer = Pick<OfferRow, "offer_type" | "price_thb" | "price_unit" | "negotiable" | "deposit_months" | "advance_months" | "min_term_months" | "min_term_days" | "lease_years" | "details" | "legal_flags" | "license_status">;

/** แท็บรูปแบบข้อเสนอ — ซื้อ / เช่า / เช่าระยะสั้น / เซ้ง / เช่าซื้อ / ขายดาวน์ แต่ละแท็บมีราคาและเงื่อนไขของตัวเอง */
export function OfferTabs({ offers, t, lang, hiddenNote }: { offers: Offer[]; t: Dict; lang: "th" | "en"; hiddenNote?: boolean }) {
  const [i, setI] = useState(0);
  if (!offers.length) return null;
  const o = offers[Math.min(i, offers.length - 1)];
  const d = (o.details ?? {}) as Record<string, number | string | null>;
  const money = (v: unknown) => (typeof v === "number" ? formatThb(v, lang) : null);
  const rows: [string, string | null][] = [];
  if (o.offer_type === "rent") {
    if (o.deposit_months != null || o.advance_months != null) rows.push([t.f_deposit, fmt(t.d_deposit_adv, { deposit: o.deposit_months ?? 0, advance: o.advance_months ?? 0 })]);
    if (o.min_term_months) rows.push([t.f_min_term_months, fmt(t.d_min_term_m, { n: o.min_term_months })]);
  }
  if (o.offer_type === "rent_short" && o.min_term_days) rows.push([t.f_min_term_days, fmt(t.d_term_days, { n: o.min_term_days })]);
  if (o.offer_type === "leasehold" && o.lease_years) rows.push([t.f_lease_years, fmt(t.d_lease_years, { n: o.lease_years })]);
  if (o.offer_type === "rent_to_own") {
    rows.push([t.d_option_price, money(d.option_price_thb)]);
    if (d.rent_credit_pct != null) rows.push([t.d_rent_credit, `${d.rent_credit_pct}%`]);
    if (d.option_months != null) rows.push([t.f_option_months, `${d.option_months}`]);
    if (o.min_term_months) rows.push([t.f_min_term_months, fmt(t.d_min_term_m, { n: o.min_term_months })]);
  }
  if (o.offer_type === "down_transfer") {
    rows.push([t.d_down_paid, money(d.down_paid_thb)]);
    if (d.remaining_thb != null) rows.push([t.d_remaining, money(d.remaining_thb)]);
  }
  const T = t as Record<string, string>;
  const yn = (v: unknown) => (v === true ? T.d_yes : null);
  if (o.offer_type === "coliving") { rows.push([T.x_rooms_total, d.rooms_total != null ? String(d.rooms_total) : null]); rows.push([T.x_shared_facilities, yn(d.shared_facilities)]); }
  if (o.offer_type === "space_hourly") { rows.push([T.x_min_hours, d.min_hours != null ? String(d.min_hours) : null]); rows.push([T.x_capacity, d.capacity != null ? String(d.capacity) : null]); rows.push([T.x_no_overnight, yn(d.no_overnight)]); }
  if (o.offer_type === "parking") rows.push([T.x_condo_rule_checked, yn(d.condo_rule_checked)]);
  if (o.offer_type === "land_lease") { if (o.lease_years) rows.push([t.f_lease_years, fmt(t.d_lease_years, { n: o.lease_years })]); rows.push([T.x_not_spk, yn(d.not_spk)]); }
  if (o.offer_type === "sale_leaseback") { rows.push([T.x_leaseback_rent, money(d.leaseback_rent_thb)]); rows.push([T.x_leaseback_months, d.leaseback_months != null ? String(d.leaseback_months) : null]); }
  if (o.offer_type === "best_offer") rows.push([T.x_closes_on, typeof d.closes_on === "string" ? d.closes_on : null]);
  if (o.offer_type === "investor_wanted") { rows.push([T.x_annual_return, d.annual_return_pct != null ? `${d.annual_return_pct}%` : null]); rows.push([T.x_term_months, d.term_months != null ? String(d.term_months) : null]); rows.push([T.x_deal_kind, typeof d.deal_kind === "string" ? T[`x_opt_${d.deal_kind}`] ?? d.deal_kind : null]); rows.push([T.x_registered, yn(d.registered_at_land_office)]); }
  return (
    <section aria-label={t.d_offers} data-testid="offers">
      <div role="tablist" className="no-scrollbar flex gap-2 overflow-x-auto">
        {offers.map((x, k) => (
          <button key={x.offer_type} role="tab" type="button" aria-selected={k === i} data-nobusy="true" data-testid={`offer-tab-${x.offer_type}`} onClick={() => setI(k)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${k === i ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}>
            {lbl(t, "offer_", x.offer_type).split(" (")[0]}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-4 rounded-2xl bg-surface-2 p-5" data-testid="offer-panel">
        <p className="font-display text-4xl font-bold text-ink" data-testid="offer-price">{priceLabel(o, lang, units(t))}</p>
        {o.negotiable && <p className="mt-1 text-sm text-primary">{t.d_negotiable}</p>}
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {rows.filter(([, v]) => v).map(([k, v]) => (<div key={k} className="flex justify-between gap-3 border-b border-line py-1.5"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>))}
        </dl>
        {o.offer_type === "rent_short" && o.license_status !== "verified" && hiddenNote && (
          <p className="mt-3 flex gap-2 rounded-xl bg-warning/10 p-3 text-xs" role="note" data-testid="short-not-public"><Clock aria-hidden className="mt-0.5 size-4 shrink-0" />{t.d_not_public} ({lbl(t, "license_", o.license_status)})</p>
        )}
        {o.legal_flags.length > 0 && (
          <ul className="mt-3 space-y-2">
            {o.legal_flags.map((c) => (<li key={c} className="flex gap-2 text-xs text-muted"><AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />{(t as Record<string, string>)[c]}</li>))}
          </ul>
        )}
      </div>
    </section>
  );
}
