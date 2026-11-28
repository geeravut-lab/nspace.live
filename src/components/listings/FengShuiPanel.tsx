import Link from "next/link";
import { Compass } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { gradeKey } from "@/lib/fengshui/badge";
import type { Aspect, FengShuiResult } from "@/lib/fengshui/engine";

export const ASPECTS: Aspect[] = ["direction", "element", "location", "interior"];

export function AspectBars({ t, aspects }: { t: Dict; aspects: Record<Aspect, number | null> }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" data-testid="match-aspects">
      {ASPECTS.map((a) => {
        const v = aspects[a];
        return (
          <li key={a}>
            <div className="flex items-baseline justify-between text-sm"><span className="font-medium">{t[`asp_${a}` as const]}</span><span className="tabular-nums text-muted" data-testid={`asp-${a}`}>{v == null ? "—" : v}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" role="presentation"><div className="h-full rounded-full bg-primary" style={{ width: `${v ?? 0}%` }} /></div>
          </li>
        );
      })}
    </ul>
  );
}

/** กล่องสรุปฮวงจุ้ยบนหน้าทรัพย์ — เป็นความเชื่อ แยกจากคะแนนการอยู่อาศัยจริง */
export function FengShuiPanel({ t, lang, slug, result, personal, signedIn }: { t: Dict; lang: "th" | "en"; slug: string; result: FengShuiResult; personal: boolean; signedIn: boolean }) {
  return (
    <section aria-labelledby="fs-h" data-testid="fs-panel">
      <h2 id="fs-h" className="gold-rule font-display text-2xl font-semibold">{t.match_report_title}</h2>
      <div className="mt-5 card p-5">
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid size-24 shrink-0 place-items-center rounded-full border-4 border-gold bg-navy text-on-navy" data-testid="fs-score">
            <div className="text-center"><div className="font-display text-3xl font-bold leading-none">{result.score}</div><div className="text-[11px] text-gold-light">{result.grade}</div></div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t[gradeKey(result.grade)]}</p>
            <p className="mt-1 text-xs text-muted">{personal ? t.match_badge_personal : t.match_generic_note} · {t.match_confidence} {Math.round(result.confidence * 100)}%</p>
            {!personal && (
              <Link href={signedIn ? "/match" : "/login?next=/match"} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline" data-testid="fs-cta-profile"><Compass aria-hidden className="size-4" />{t.match_cta_profile}</Link>
            )}
          </div>
        </div>
        <div className="mt-5"><AspectBars t={t} aspects={result.aspects} /></div>
        {result.strengths.length > 0 && (
          <div className="mt-5"><p className="text-sm font-semibold text-primary">{t.match_strengths}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{result.strengths.slice(0, 3).map((s) => <li key={s.id}>{lang === "en" ? s.en : s.th}</li>)}</ul></div>
        )}
        {result.warnings.length > 0 && (
          <div className="mt-4"><p className="text-sm font-semibold text-warning">{t.match_warnings}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{result.warnings.slice(0, 3).map((s) => <li key={s.id}>{lang === "en" ? s.en : s.th}</li>)}</ul></div>
        )}
        <Link href={`/p/${slug}/fengshui`} className="btn btn-outline mt-5 min-h-11" data-testid="fs-report-link">{t.match_report_link}</Link>
        <p className="mt-4 text-xs text-muted">{result.disclaimer[lang]}</p>
        <p className="mt-1 text-xs text-muted">{t.match_practical_note}</p>
      </div>
    </section>
  );
}
