import Link from "next/link";
import type { Dict } from "@/lib/i18n/dict";
import { typeName, type ServiceType } from "@/lib/services/server";
import { isRequestable } from "@/lib/services/rules";

/** ลำดับบริการที่เสนอบนหน้าทรัพย์ ตามบริบท: ผู้ซื้อ (ขาย) · ผู้เช่า · เจ้าของทรัพย์ — ไม่ใช่การยัดเยียด: แสดงสูงสุด 4 รายการ เปิดให้บริการก่อน */
export function suggestionCodes(o: { propertyType: string; sourceType: string; offerTypes: string[]; isOwner: boolean }): string[] {
  const sale = o.offerTypes.some((t) => ["sale", "sale_leaseback", "best_offer", "down_transfer", "rent_to_own"].includes(t));
  const rent = o.offerTypes.some((t) => ["rent", "rent_short", "coliving", "leasehold", "land_lease"].includes(t));
  if (o.isOwner) return ["photo_drone", "staging", "presale_makeover", "renovation", "landscape", "rental_mgmt"];
  const land = o.propertyType === "land";
  const condo = o.propertyType === "condo";
  const out: string[] = [];
  if (sale) {
    if (o.sourceType === "new_project") out.push("inspect_handover");
    else if (!land) out.push("inspect_property");
    out.push("legal_dd");
    if (land) out.push("land_survey", "land_fill", "landscape");
    else out.push("repair_estimate", "renovation", ...(condo ? [] : ["landscape"]), "proxy_visit");
  }
  if (rent) out.push("move_in_clean", "moving", "handyman");
  if (!out.length) out.push("renovation", "move_in_clean");
  return [...new Set(out)];
}

export function ListingServices({ t, ui, types, codes, listingId }: { t: Dict; ui: string; types: ServiceType[]; codes: string[]; listingId: string }) {
  const by = new Map(types.map((x) => [x.code, x]));
  const picked = codes.map((c) => by.get(c)).filter((x): x is ServiceType => !!x);
  const items = [...picked.filter(isRequestable), ...picked.filter((x) => !isRequestable(x))].slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="ls-h" data-testid="listing-services">
      <h2 id="ls-h" className="gold-rule font-display text-2xl font-semibold">{t.s12_ls_title}</h2>
      <p className="mt-3 text-sm text-muted">{t.s12_ls_desc}</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((x) => (
          <li key={x.code}>
            {isRequestable(x) ? (
              <Link href={`/services/${x.code}?listing=${listingId}`} className="card flex min-h-[4.5rem] items-center justify-between gap-3 p-4 transition hover:border-primary" data-testid="ls-item" data-code={x.code} data-active="1">
                <span className="font-semibold">{typeName(x, ui)}</span><span className="shrink-0 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">{t.s12_ls_go}</span>
              </Link>
            ) : (
              <div className="card flex min-h-[4.5rem] items-center justify-between gap-3 p-4" data-testid="ls-item" data-code={x.code} data-active="0">
                <span className="font-semibold">{typeName(x, ui)}</span><span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">{t.s12_coming_soon}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3"><Link href="/services" className="text-sm font-medium text-primary underline" data-testid="ls-all">{t.s12_ls_all}</Link></p>
    </section>
  );
}
