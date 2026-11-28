import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { loadPrices, activePlan } from "@/lib/pay/server";
import { PLANS } from "@/lib/pay/rules";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { PlanButtons } from "./PlanButtons";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navPlans };
}

export default async function PlansPage() {
  const [{ t, lang }, user, prices] = await Promise.all([getT(), getUser(), loadPrices()]);
  const mine = user ? await activePlan(user.id) : null;
  const rows = (Object.keys(PLANS) as (keyof typeof PLANS)[]).map((k) => ({ key: k, price: prices[PLANS[k].code], def: PLANS[k] }));
  const extra = ["boost_7d", "boost_30d", "fs_report", "fs_pack5", "fs_family", "deed_check"].map((c) => prices[c]).filter((p) => p && p.active);
  return (
    <>
      <BackLink pathname="/plans" t={t} />
      <PageHeader title={t.plan_title} desc={t.plan_desc} />
      {mine && <p className="card mb-4 p-4 text-sm" data-testid="plan-active">{t.plan_current}: <b>{mine.plan}</b> · {t.plan_until} {new Date(mine.ends_at).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok" })} · {t.plan_credits}: {mine.boost_credits}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((r) => r.price && (
          <section key={r.key} className="card p-5" data-testid="plan-card" data-plan={r.key}>
            <h2 className="text-lg font-semibold">{lang === "th" ? r.price.label_th : r.price.label_en}</h2>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatThb(r.price.amount_thb, lang)}<span className="text-sm text-muted"> / {t.unit_month}</span></p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
              <li>{t.plan_feat_credits.replace("{n}", String(r.def.boostCredits))}</li>
              <li>{r.def.offMarket ? t.plan_feat_offmarket : t.plan_feat_no_offmarket}</li>
              <li>{t.plan_feat_badge}</li>
            </ul>
            {r.price.active ? <PlanButtons t={t} plan={r.key} signedIn={Boolean(user)} /> : <p className="mt-3 text-sm text-muted">{t.price_off}</p>}
          </section>
        ))}
      </div>
      <section className="card mt-6 p-5" aria-label={t.plan_other}>
        <h2 className="font-semibold">{t.plan_other}</h2>
        <ul className="mt-2 divide-y divide-line text-sm" data-testid="price-list">
          {extra.map((p) => <li key={p.code} className="flex justify-between py-2" data-code={p.code}><span>{lang === "th" ? p.label_th : p.label_en}</span><span className="tabular-nums">{formatThb(p.amount_thb, lang)}</span></li>)}
        </ul>
        <p className="mt-3 text-xs text-muted">{t.plan_note}</p>
      </section>
    </>
  );
}
