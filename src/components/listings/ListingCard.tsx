import Link from "next/link";
import { Bath, BedDouble, Compass, MapPin, Ruler } from "lucide-react";
import { gradeKey } from "@/lib/fengshui/badge";
import type { Dict } from "@/lib/i18n/dict";
import type { CardData } from "@/lib/listings/types";
import type { Mode } from "@/lib/listings/constants";
import { pickDisplayOffer, priceLabel, sqwToRaiNganWa } from "@/lib/listings/format";
import { lbl, units } from "@/lib/listings/labels";
import { provinceName } from "@/lib/geo/provinces";
import { CompareButton, FavoriteButton } from "./ListingActions";

/** การ์ดทรัพย์ (ใช้ในค้นหา / รายการโปรด / ทรัพย์ของฉัน / ใกล้เคียง) */
export function ListingCard({
  c, t, lang, mode, signedIn, favorite = false, returnTo = "/search", hrefBase = "/p", showStatus = false,
}: { c: CardData; t: Dict; lang: "th" | "en"; mode?: Mode | null; signedIn: boolean; favorite?: boolean; returnTo?: string; hrefBase?: string; showStatus?: boolean }) {
  const offer = pickDisplayOffer(c.offers, mode ?? null);
  const place = [c.district, provinceName(c.province, lang)].filter(Boolean).join(", ");
  const area = c.usable_area_sqm
    ? `${Number(c.usable_area_sqm).toLocaleString()} ${t.d_sqm}`
    : c.land_area_sqw
      ? (() => {
          const r = sqwToRaiNganWa(Number(c.land_area_sqw));
          return r.rai ? `${r.rai}-${r.ngan}-${r.wa} ${t.d_rai}` : `${Number(c.land_area_sqw).toLocaleString()} ${t.d_wa}`;
        })()
      : null;
  const sold = c.status === "sold" || c.status === "rented" || c.status === "reserved";
  return (
    <article className="card group relative overflow-hidden transition-transform duration-500 hover:-translate-y-1" data-testid="listing-card" data-slug={c.slug}>
      <Link href={`${hrefBase}/${c.slug}`} className="block">
        <div className="relative aspect-[3/2] overflow-hidden bg-navy">
          {c.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.cover} alt="" loading="lazy" decoding="async" width={640} height={427} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
          ) : (
            <div className="grid h-full w-full place-items-center text-on-navy-muted text-sm">{lbl(t, "type_", c.property_type)}</div>
          )}
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {c.featured && <span className="rounded-full bg-gold-light px-2.5 py-1 text-[11px] font-semibold text-navy" data-testid="featured-badge">{t.boost_badge}</span>}
            <span className="rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-medium text-gold-light backdrop-blur">{lbl(t, "source_", c.source_type)}</span>
            {(showStatus || sold) && c.status !== "published" && (
              <span className="rounded-full bg-gold-light px-2.5 py-1 text-[11px] font-semibold text-navy">{lbl(t, "status_", c.status)}</span>
            )}
          </div>
          {c.match && (
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-semibold text-gold-light backdrop-blur" data-testid="match-pill" data-score={c.match.score} data-personal={c.match.personal ? "1" : "0"}
              title={`${c.match.personal ? t.match_badge_personal : t.match_badge} · ${t[gradeKey(c.match.grade)]}`}>
              <Compass aria-hidden className="size-3.5" />{c.match.personal ? t.match_badge_personal : t.match_badge} {c.match.score}
            </span>
          )}
          {c.imageCount > 1 && <span className="absolute bottom-3 left-3 rounded-full bg-navy/80 px-2 py-0.5 text-[11px] text-on-navy">{c.imageCount} {t.d_photos}</span>}
        </div>
        <div className="p-4">
          <p className="font-display text-[1.65rem] font-bold leading-tight text-ink" data-testid="card-price">
            {offer ? priceLabel(offer, lang, units(t)) : "—"}
          </p>
          {c.offers.length > 1 && (
            <p className="mt-0.5 flex flex-wrap gap-1 text-[11px] text-muted">
              {c.offers.map((o) => (
                <span key={o.offer_type} className="rounded-full bg-primary-soft px-2 py-0.5 text-primary">{lbl(t, "offer_", o.offer_type).split(" (")[0]}</span>
              ))}
            </p>
          )}
          <h3 className="mt-2 line-clamp-2 min-h-[2.75rem] font-semibold leading-snug">{c.title || t.own_unsaved_title}</h3>
          {place && (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted">
              <MapPin aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{place}</span>
            </p>
          )}
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {c.bedrooms != null && <span className="inline-flex items-center gap-1"><BedDouble aria-hidden className="size-4" />{c.bedrooms}</span>}
            {c.bathrooms != null && <span className="inline-flex items-center gap-1"><Bath aria-hidden className="size-4" />{c.bathrooms}</span>}
            {area && <span className="inline-flex items-center gap-1"><Ruler aria-hidden className="size-4" />{area}</span>}
          </p>
        </div>
      </Link>
      <div className="absolute right-3 top-3 flex gap-1.5">
        <CompareButton listingId={c.id} t={t} />
        <FavoriteButton listingId={c.id} initial={favorite} signedIn={signedIn} t={t} returnTo={returnTo} />
      </div>
    </article>
  );
}
