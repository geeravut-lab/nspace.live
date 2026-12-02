import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { viewerContext } from "@/lib/fengshui/match";
import { solarYear } from "@/lib/fengshui/core";
import { BRANCHES, bestDays, rateRange, yearBranch, type Purpose } from "@/lib/fengshui/calendar";
import { DISCLAIMER } from "@/lib/fengshui/data";
import { PageHeader } from "@/components/PageHeader";
import { bangkokDate } from "@/lib/automation/rules";
import { fixedNow } from "./now";
import { after } from "next/server";
import { headers } from "next/headers";
import { trackUsage } from "@/lib/usage/server";
import Link from "next/link";
import { getType, canUseType } from "@/lib/services/server";
import { isRequestable } from "@/lib/services/rules";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.au_title };
}

export default async function AuspiciousPage({ searchParams }: { searchParams: Promise<{ purpose?: string; from?: string; days?: string }> }) {
  if (!(await featureEnabled("feng_shui"))) notFound();
  const sp = await searchParams;
  const { t, lang } = await getT();
  const user = await getUser();
  if (sp.purpose || sp.from || sp.days) { const ua = (await headers()).get("user-agent"); const uid = user?.id ?? null; after(async () => { await trackUsage({ kind: "tool", key: "auspicious" }, uid, ua); }); }
  const purpose: Purpose = sp.purpose === "move_in" ? "move_in" : "transfer";
  const today = bangkokDate(fixedNow());
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") && !Number.isNaN(Date.parse(sp.from!)) ? sp.from! : today;
  const days = Math.max(7, Math.min(120, Number(sp.days) || 60));
  const { profile } = await viewerContext(user?.id ?? null);
  const people = profile ? [{ date: profile.birth_date }, ...profile.members.map((m) => ({ date: m.birth_date }))] : [];
  const birthBranches = people.map((p) => yearBranch(solarYear(p.date).year));
  const cy = solarYear(from).year;
  const rated = rateRange(from, days, { purpose, birthBranches, chineseYear: cy });
  const best = bestDays(rated, 8);
  const hw = purpose === "move_in" && (await featureEnabled("services")) ? await getType("housewarming") : null;
  const bookOn = !!hw && isRequestable(hw) && (await canUseType(hw, user?.id ?? null));
  const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const reason = (r: string) => (t as Record<string, string>)[`au_r_${r.split(":")[0]}`] ?? r;
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.au_title} desc={t.au_desc} />
      <form className="card mb-6 grid gap-3 p-4 sm:grid-cols-4" data-testid="au-form">
        <label className="block text-sm font-medium sm:col-span-2">{t.au_purpose}
          <select name="purpose" defaultValue={purpose} className="field mt-1" data-testid="au-purpose"><option value="transfer">{t.au_transfer}</option><option value="move_in">{t.au_move_in}</option></select></label>
        <label className="block text-sm font-medium">{t.au_from}<input type="date" name="from" defaultValue={from} className="field mt-1" data-testid="au-from" /></label>
        <label className="block text-sm font-medium">{t.au_days}<input name="days" inputMode="numeric" defaultValue={days} className="field mt-1" /></label>
        <button className="btn btn-primary min-h-11 sm:col-span-4" data-testid="au-go">{t.au_go}</button>
      </form>
      <p className="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary" data-testid="au-profile">{profile ? `${t.au_using_profile} (${people.length})` : t.au_no_profile}</p>
      <section><h2 className="gold-rule font-display text-2xl font-semibold">{t.au_best}</h2>
        {best.length === 0 ? <p className="mt-5 text-sm text-muted" data-testid="au-none">{t.au_none}</p> : (
          <ol className="mt-5 space-y-2" data-testid="au-best">
            {best.map((d) => (
              <li key={d.date} className="card flex flex-wrap items-center justify-between gap-2 p-3" data-testid="au-day" data-date={d.date} data-score={d.score}>
                <span className="font-medium">{fmt(d.date)}</span>
                <span className="text-xs text-muted">{d.pillar} · {d.officer} · {d.reasons.filter((r) => r !== `officer:${d.officer}`).map(reason).join(", ")}{d.boundary ? ` · ${t.au_boundary}` : ""}</span>
                <b className="rounded-full bg-primary-soft px-3 py-1 text-sm text-primary">+{d.score}</b>
                {bookOn && <Link href={`/services/housewarming?date=${d.date}`} className="btn btn-outline min-h-10 text-sm" data-testid="au-book">{t.s12_ausp_book}</Link>}
              </li>
            ))}
          </ol>
        )}
      </section>
      <p className="mt-6 text-xs text-muted">{DISCLAIMER[lang]} {t.au_note} {profile ? "" : `(${BRANCHES.length})`}</p>
    </div>
  );
}
