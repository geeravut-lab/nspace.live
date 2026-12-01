"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import type { CardData } from "@/lib/listings/types";
import { clearCompare, COMPARE_KEY, removeCompare, useStored } from "@/lib/client-store";
import { getCardsAction } from "@/app/actions/listings";
import { trackTool } from "@/lib/usage/client";
import { formatThb, pickDisplayOffer, priceLabel } from "@/lib/listings/format";
import { lbl, units } from "@/lib/listings/labels";
import { provinceName } from "@/lib/geo/provinces";

export function CompareTable({ t }: { t: Dict }) {
  const ids = useStored(COMPARE_KEY);
  const key = ids.join(",");
  const [data, setData] = useState<{ key: string; cards: CardData[]; lang: "th" | "en" } | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    getCardsAction(key.split(",")).then((r) => { if (live) { setData({ key, ...r }); if (r.cards.length >= 2) trackTool("compare"); } });
    return () => { live = false; };
  }, [key]);

  if (!ids.length) return <p className="card p-8 text-center text-muted" data-testid="cmp-empty">{t.cmp_empty}</p>;
  const lang = data?.lang ?? "th";
  const cards = (data?.key === key ? data.cards : []).filter((c) => ids.includes(c.id));
  if (!cards.length) return <div className="grid place-items-center p-12"><span className="ns-spinner size-8 text-primary" aria-hidden /></div>;

  const sqm = (c: CardData) => (c.usable_area_sqm ? Number(c.usable_area_sqm) : c.land_area_sqw ? Number(c.land_area_sqw) * 4 : null);
  const rows: [string, (c: CardData) => React.ReactNode][] = [
    [t.cmp_row_price, (c) => { const o = pickDisplayOffer(c.offers); return o ? <b>{priceLabel(o, lang, units(t))}</b> : "—"; }],
    [t.cmp_row_offers, (c) => c.offers.map((o) => lbl(t, "offer_", o.offer_type).split(" (")[0]).join(", ") || "—"],
    [t.cmp_row_type, (c) => lbl(t, "type_", c.property_type)],
    [t.cmp_row_source, (c) => lbl(t, "source_", c.source_type)],
    [t.cmp_row_place, (c) => [c.district, provinceName(c.province, lang)].filter(Boolean).join(", ") || "—"],
    [t.cmp_row_usable, (c) => (c.usable_area_sqm ? `${Number(c.usable_area_sqm).toLocaleString()} ${t.d_sqm}` : "—")],
    [t.cmp_row_land, (c) => (c.land_area_sqw ? `${Number(c.land_area_sqw).toLocaleString()} ${t.d_wa}` : "—")],
    [t.cmp_row_beds, (c) => c.bedrooms ?? "—"],
    [t.cmp_row_baths, (c) => c.bathrooms ?? "—"],
    [t.cmp_row_psqm, (c) => { const o = c.offers.find((x) => x.offer_type === "sale"); const a = sqm(c); return o && a ? formatThb(o.price_thb / a, lang) : "—"; }],
    [t.cmp_feng, (c) => (c.match ? <span data-testid="cmp-match"><b>{c.match.score}</b> · {c.match.grade}</span> : "—")],
  ];
  return (
    <div data-testid="cmp-table">
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="bg-surface-2">
              <th className="w-32 p-3 text-left" />
              {cards.map((c) => (
                <th key={c.id} className="min-w-44 p-3 text-left align-top">
                  <Link href={`/p/${c.slug}`} className="block font-semibold text-primary hover:underline">{c.title}</Link>
                  <button type="button" data-nobusy="true" onClick={() => removeCompare(c.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-muted" data-testid="cmp-remove"><X aria-hidden className="size-3" />{t.cmp_remove}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, f]) => (
              <tr key={label} className="border-t border-line"><th className="p-3 text-left font-medium text-muted">{label}</th>{cards.map((c) => <td key={c.id} className="p-3">{f(c)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" data-nobusy="true" onClick={clearCompare} className="mt-4 text-sm text-muted underline">{t.cmp_clear}</button>
    </div>
  );
}
