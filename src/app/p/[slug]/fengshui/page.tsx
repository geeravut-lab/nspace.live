import { trackUsage } from "@/lib/usage/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser, isAdminUser } from "@/lib/auth/server";
import { isStaffUser } from "@/lib/listings/server";
import { reportAccess } from "@/lib/pay/server";
import { trackEvent } from "@/lib/analytics/server";
import { ReportLock } from "./ReportLock";
import { formatThb } from "@/lib/listings/format";
import { getListingBySlug } from "@/lib/listings/detail";
import { analyze } from "@/lib/fengshui/engine";
import { listingToInput } from "@/lib/fengshui/match-input";
import { matchReport } from "@/lib/fengshui/match";
import { externalReport } from "@/lib/fengshui/provider";
import { gradeKey } from "@/lib/fengshui/badge";
import { FLAG_BY_ID } from "@/lib/fengshui/data";
import { AspectBars } from "@/components/listings/FengShuiPanel";
import { pickText } from "@/lib/listings/text";
import { BackLink } from "@/components/BackLink";
import { canUseType, getType } from "@/lib/services/server";
import { featureEnabled } from "@/lib/flags/server";
import { isRequestable } from "@/lib/services/rules";
import { sectionOn } from "@/lib/listings/facing";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.match_report_title, robots: { index: false } };
}

const GRID = ["SE", "S", "SW", "E", "C", "W", "NE", "N", "NW"] as const;

export default async function ReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getListingBySlug(slug);
  if (!d) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  const reveal = Boolean(user && (user.id === d.listing.owner_id || (await isAdminUser(user.id))));
  if (!sectionOn(d.listing, "show_fengshui") && !reveal) notFound();   // ผู้ลงประกาศปิดรายงานฮวงจุ้ย: ผู้เข้าชมได้ 404 (เจ้าของ/แอดมินดูได้)
  const report = await matchReport(d.listing.id, user?.id ?? null, { revealUnit: reveal });
  if (!report) notFound();
  const { result: r, personal, hasData, profile, row } = report;
  const title = pickText({ th: d.listing.title_th, en: d.listing.title_en, zh: d.listing.title_zh }, ui) || slug;
  const tx = (m: { th: string; en: string }) => (lang === "en" ? m.en : m.th);

  const access = await reportAccess(user?.id ?? null, d.listing.id, d.listing.owner_id, user ? await isStaffUser(user.id) : false);
  if (hasData && access.locked) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="fs-report" data-locked="1">
        <BackLink pathname={`/p/${slug}/fengshui`} t={t} />
        <h1 className="mt-3 font-display text-3xl font-semibold">{t.match_report_title}</h1>
        <p className="mt-1 text-muted"><Link href={`/p/${slug}`} className="hover:underline">{title}</Link></p>
        <section className="card mt-6 p-5">
          <p className="text-lg font-semibold" data-testid="fs-locked-grade">{t[gradeKey(r.grade)]} · {r.score}</p>
          <ReportLock t={t} listingId={d.listing.id} signedIn={Boolean(user)} price={formatThb(access.price ?? 0, lang)} credits={access.credits} slug={slug} />
        </section>
      </div>
    );
  }
  if (user && hasData) await trackEvent("report_viewed", user.id);
  if (hasData) void trackUsage({ kind: "tool", key: "fs_report" }, user?.id ?? null);
  const ext = hasData && user ? await externalReport(d.listing.id, user.id, listingToInput(row, null, null)) : null;

  // ครอบครัว: คำนวณรายคน (ไม่แสดงวันเกิด)
  let household: { nickname: string; relation: string; score: number; grade: string }[] = [];
  if (profile && profile.members.length) {
    const { data: priv } = await supabaseAdmin().from("listing_private").select("house_number").eq("listing_id", d.listing.id).maybeSingle();
    household = profile.members.map((m) => {
      const res = analyze({ ...listingToInput(row, priv?.house_number ?? null, null), owner: { birthDate: m.birth_date, gender: m.gender } });
      return { nickname: m.nickname, relation: m.relation, score: res.score, grade: res.grade };
    });
  }

  const adj = (await featureEnabled("services")) ? await getType("fengshui_adjust") : null;
  const adjustOn = !!adj && isRequestable(adj) && (await canUseType(adj, user?.id ?? null));
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="fs-report">
      <BackLink pathname={`/p/${slug}/fengshui`} t={t} />
      <h1 className="mt-3 font-display text-3xl font-semibold">{t.match_report_title}</h1>
      <p className="mt-1 text-muted"><Link href={`/p/${slug}`} className="hover:underline">{title}</Link></p>
      {adjustOn && hasData && <p className="mt-3"><Link href={`/services/fengshui_adjust?listing=${d.listing.id}`} className="btn btn-outline min-h-11" data-testid="fs-adjust-cta">{t.s12_fs_adjust_cta}</Link></p>}

      {!hasData ? (
        <p className="card mt-6 p-6 text-muted" data-testid="fs-nodata">{t.match_need_data}</p>
      ) : (
        <>
          <section className="card mt-6 p-5">
            <div className="flex flex-wrap items-center gap-5">
              <div className="grid size-28 shrink-0 place-items-center rounded-full border-4 border-gold bg-navy text-on-navy">
                <div className="text-center"><div className="font-display text-4xl font-bold leading-none" data-testid="fs-report-score">{r.score}</div><div className="text-xs text-gold-light">{r.grade}</div></div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold">{t[gradeKey(r.grade)]}</p>
                <p className="text-sm text-muted">{personal ? t.match_badge_personal : t.match_generic_note} · {t.match_confidence} {Math.round(r.confidence * 100)}%</p>
                {!personal && <Link href={user ? "/match" : "/login?next=/match"} className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-primary hover:underline">{t.match_cta_profile}</Link>}
              </div>
            </div>
            <div className="mt-5"><AspectBars t={t} aspects={r.aspects} /></div>
          </section>

          {ext && (
            <section className="card mt-5 p-5" data-testid="fs-external">
              <h2 className="font-semibold">{t.adm_fs_external} {ext.cached ? t.adm_fs_external_cached : ""}</h2>
              <p className="mt-2 font-display text-3xl font-bold" data-testid="fs-external-score">{ext.result.score} <span className="text-base font-normal text-muted">{ext.result.grade}</span></p>
              {ext.result.warnings.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">{ext.result.warnings.map((w) => <li key={w.id}>{tx(w)}</li>)}</ul>}
            </section>
          )}

          <section className="card mt-5 p-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {r.facing.sector && <div><dt className="text-muted">{t.match_house_face}</dt><dd className="font-semibold">{t[`dir_${r.facing.sector}` as const]} {Math.round(r.facing.deg ?? 0)}°{r.facing.faceMountain ? ` · ${r.facing.faceMountain}` : ""}</dd></div>}
              {r.facing.sitDeg != null && <div><dt className="text-muted">{t.match_house_sit}</dt><dd className="font-semibold">{Math.round(r.facing.sitDeg)}°{r.facing.sitMountain ? ` · ${r.facing.sitMountain}` : ""}</dd></div>}
              {r.houseGua && <div><dt className="text-muted">{t.match_house_gua}</dt><dd className="font-semibold">{r.houseGua.name} · {t[`el_${r.houseGua.element}` as const]} · {r.houseGua.group === "east" ? t.match_group_east : t.match_group_west}</dd></div>}
              {r.period && <div><dt className="text-muted">{t.match_period}</dt><dd className="font-semibold">{r.period}</dd></div>}
              {r.owner && <div><dt className="text-muted">{t.match_kua}</dt><dd className="font-semibold">{r.owner.kua} · {t[`el_${r.owner.element}` as const]}</dd></div>}
              {r.owner?.doorStar && <div><dt className="text-muted">{t.match_door_star}</dt><dd className="font-semibold">{t[`mansion_${r.owner.doorStar}` as const]}</dd></div>}
            </dl>
            {r.notes.includes("LICHUN_BOUNDARY") && <p className="mt-3 text-xs text-warning">{t.match_lichun}</p>}
          </section>

          {r.chart && (
            <section className="card mt-5 p-5" data-testid="fs-chart">
              <h2 className="font-semibold">{t.match_chart} — {tx(r.chart.label)}</h2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center" role="group" aria-label={t.match_chart}>
                {GRID.map((p) => (
                  <div key={p} className={`rounded-xl border p-2 ${p === (r.facing.sector ?? "") ? "border-gold bg-gold-light/30" : "border-line"}`}>
                    <div className="text-[11px] text-muted">{p}</div>
                    <div className="font-display text-xl font-semibold">{r.chart!.base[p]}</div>
                    <div className="text-xs text-muted">{r.chart!.mountain[p]} · {r.chart!.water[p]}</div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">{t.match_chart_base} / {t.match_chart_mountain} · {t.match_chart_water}</p>
              {r.annual && <p className="mt-2 text-sm">{t.match_annual} {r.annual.year}: <b>{r.annual.doorStar}</b></p>}
            </section>
          )}

          {r.strengths.length > 0 && <section className="card mt-5 p-5"><h2 className="font-semibold text-primary">{t.match_strengths}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.strengths.map((s) => <li key={s.id}>{tx(s)}</li>)}</ul></section>}
          {r.warnings.length > 0 && <section className="card mt-5 p-5"><h2 className="font-semibold text-warning">{t.match_warnings}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.warnings.map((s) => <li key={s.id}>{tx(s)}</li>)}</ul></section>}
          {r.remedies.length > 0 && <section className="card mt-5 p-5"><h2 className="font-semibold">{t.match_remedies}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.remedies.map((s) => <li key={s.id}>{tx(s)}</li>)}</ul></section>}

          {r.warnings.some((w) => FLAG_BY_ID.has(w.id)) && (
            <section className="card mt-5 p-5" data-testid="fs-renovation">
              <h2 className="font-semibold">{t.ren_title}</h2>
              <p className="mt-1 text-xs text-muted">{t.ren_desc}</p>
              {(["first", "then"] as const).map((grp) => {
                const items = r.warnings.map((w) => FLAG_BY_ID.get(w.id)).filter((f): f is NonNullable<typeof f> => Boolean(f)).filter((f) => (grp === "first" ? f.w >= 4 : f.w < 4)).sort((a, b) => b.w - a.w);
                return items.length ? (
                  <div key={grp} className="mt-3"><p className="text-sm font-medium">{grp === "first" ? t.ren_do_first : t.ren_then}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{items.map((f) => <li key={f.id} data-testid="ren-item">{lang === "en" ? f.en : f.th} — <span className="text-muted">{f.fix ?? t.ren_no_fix}</span></li>)}</ul></div>
                ) : null;
              })}
            </section>
          )}

          {household.length > 0 && (
            <section className="card mt-5 p-5" data-testid="fs-household">
              <h2 className="font-semibold">{t.match_members}</h2>
              <ul className="mt-2 divide-y divide-line text-sm">
                {household.map((m, i) => <li key={i} className="flex items-center justify-between py-2"><span>{m.nickname} <span className="text-muted">· {t[`rel_${m.relation}` as keyof typeof t]}</span></span><b>{m.score} · {m.grade}</b></li>)}
              </ul>
            </section>
          )}
        </>
      )}
      <p className="mt-6 text-xs text-muted">{r.disclaimer[lang]}</p>
      <p className="mt-1 text-xs text-muted">{t.match_practical_note}</p>
    </div>
  );
}
