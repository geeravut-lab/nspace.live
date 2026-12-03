import { ProviderInvite } from "@/components/services/ProviderInvite";
import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { featureEnabled } from "@/lib/flags/server";
import { fmt } from "@/lib/i18n/dict";
import { PageHeader } from "@/components/PageHeader";
import { getUser } from "@/lib/auth/server";
import { loadTypes, typeDesc, typeName, visibleTypes } from "@/lib/services/server";
import { notFound } from "next/navigation";
import { isRequestable, isVisitFlow } from "@/lib/services/rules";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_catalog_title, description: t.s12_catalog_desc };
}

export default async function ServicesPage() {
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, ui }, user, all] = await Promise.all([getT(), getUser(), loadTypes()]);
  const types = await visibleTypes(all, user?.id ?? null);
  const groups = [1, 2, 3, 4, 5, 6].map((g) => ({ g, items: types.filter((x) => x.group_no === g) }));
  const flowLabel = (f: string) => (t as Record<string, string>)[`s12_flow_${f}`] ?? f;
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10" data-testid="services-page">
      <PageHeader title={t.s12_catalog_title} desc={t.s12_catalog_desc} />
      <ol className="mb-8 grid gap-3 sm:grid-cols-4" aria-label={t.s12_how_title}>
        {[1, 2, 3, 4].map((n) => <li key={n} className="card flex items-start gap-3 p-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-navy-deep">{n}</span><span className="text-sm">{(t as Record<string, string>)[`s12_how_${n}`]}</span></li>)}
      </ol>
      {groups.map(({ g, items }) => items.length === 0 ? null : (
        <section key={g} className="mb-8" aria-labelledby={`g${g}`} data-testid="svc-group">
          <h2 id={`g${g}`} className="gold-rule font-display text-2xl font-semibold">{(t as Record<string, string>)[`s12_group_${g}`]}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((x) => {
              const body = (
                <>
                  <div className="flex items-start justify-between gap-2"><span className="text-xs text-muted">{x.num}{x.audience === "pilot" ? <> · <b className="text-gold-ink" data-testid="svc-pilot-badge">{t.s12_pilot_badge}</b></> : null}</span>{isRequestable(x) ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">{t.s12_open}</span> : <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{t.s12_coming_soon}</span>}</div>
                  <p className="mt-1 font-semibold">{typeName(x, ui)}</p>
                  {typeDesc(x, ui) && <p className="mt-1 line-clamp-3 text-sm text-muted">{typeDesc(x, ui)}</p>}
                  <p className="mt-2 text-xs text-muted">{flowLabel(x.flow)}{isRequestable(x) && isVisitFlow(x.flow) && x.base_price ? <> · <b className="text-ink" data-testid="svc-card-price">{x.price_mode === "per_sqm" ? fmt(t.s12_price_per_sqm_short, { rate: `฿${x.base_price.toLocaleString("en-US")}` }) : `฿${x.base_price.toLocaleString("en-US")}`}</b></> : null}</p>
                </>
              );
              return isRequestable(x) ? (
                <li key={x.code}><Link href={`/services/${x.code}`} className="card block h-full p-4 transition hover:border-primary" data-testid="svc-card" data-code={x.code}>{body}</Link></li>
              ) : (
                <li key={x.code}><div className="card h-full p-4" data-testid="svc-card-soon" data-code={x.code}>{body}</div></li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="text-xs text-muted">{t.s12_catalog_note}</p>
      <ProviderInvite t={t} where="services" />
    </div>
  );
}
