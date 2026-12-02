import Link from "next/link";
import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import { SEVERITIES, recheckProgress, sectionStats, severityCounts, type Severity } from "@/lib/services/rules";
import type { SignedMedia } from "@/lib/services/server";

type Finding = { id: string; seq: number; section: string; severity: string; title: string; detail: string | null; cost_min: number | null; cost_max: number | null; fix_status?: string | null; fix_note?: string | null };
const T = (t: Dict, k: string) => (t as Record<string, string>)[k] ?? k;
const COLOR: Record<Severity, string> = { ok: "var(--c-success)", minor: "var(--c-gold-deep)", major: "var(--c-warning)", critical: "var(--c-danger)" };
const TEXT: Record<Severity, string> = { ok: "text-success", minor: "text-ink", major: "text-warning", critical: "text-danger" };
const baht = (n: number, lang: "th" | "en") => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 0 })}`;

/** วงแหวนคะแนน 0–100 (SVG) */
function ScoreGauge({ t, score }: { t: Dict; score: number }) {
  const R = 52, C = 2 * Math.PI * R;
  const tone = score >= 80 ? COLOR.ok : score >= 60 ? COLOR.minor : score >= 40 ? COLOR.major : COLOR.critical;
  const band = score >= 80 ? "good" : score >= 60 ? "fair" : score >= 40 ? "poor" : "bad";
  return (
    <figure className="text-center" data-testid="rep-score" data-score={score}>
      <svg viewBox="0 0 130 130" className="mx-auto size-36" role="img" aria-label={fmt(t.s12_rep_score_aria, { score })}>
        <circle cx="65" cy="65" r={R} fill="none" stroke="var(--c-line)" strokeWidth="12" />
        <circle cx="65" cy="65" r={R} fill="none" stroke={tone} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(C * score) / 100} ${C}`} transform="rotate(-90 65 65)" />
        <text x="65" y="63" textAnchor="middle" fontSize="30" fontWeight="700" fill="var(--c-ink)">{score}</text>
        <text x="65" y="82" textAnchor="middle" fontSize="11" fill="var(--c-muted)">/ 100</text>
      </svg>
      <figcaption className="mt-1 text-sm font-semibold">{T(t, `s12_rep_band_${band}`)}</figcaption>
    </figure>
  );
}

/** โดนัทสัดส่วนข้อพบตามความรุนแรง + คำอธิบายเป็นตัวเลข (ไม่พึ่งสีอย่างเดียว) */
function SeverityDonut({ t, counts }: { t: Dict; counts: Record<Severity, number> }) {
  const total = SEVERITIES.reduce((s, k) => s + counts[k], 0) || 1;
  const R = 40, C = 2 * Math.PI * R;
  const segs = SEVERITIES.map((k, i) => ({ k, len: (C * counts[k]) / total, off: SEVERITIES.slice(0, i).reduce((sum, j) => sum + (C * counts[j]) / total, 0) }));
  return (
    <figure data-testid="rep-donut">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 100 100" className="size-28 shrink-0" role="img" aria-label={t.s12_rep_by_severity}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--c-line)" strokeWidth="16" />
          {segs.map(({ k, len, off }) => counts[k] ? <circle key={k} cx="50" cy="50" r={R} fill="none" stroke={COLOR[k]} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 50 50)" /> : null)}
        </svg>
        <ul className="space-y-1 text-sm">
          {SEVERITIES.map((s) => <li key={s} className="flex items-center gap-2" data-testid={`rep-count-${s}`} data-n={counts[s]}><i className="inline-block size-3 rounded-full" style={{ background: COLOR[s] }} aria-hidden /><span className={`font-medium ${TEXT[s]}`}>{T(t, `s12_sev_${s}`)}</span><b className="tabular-nums">{counts[s]}</b></li>)}
        </ul>
      </div>
    </figure>
  );
}

/** แดชบอร์ดรายงานตรวจ: คะแนน · สัดส่วนข้อพบ · รายหัวข้อ · ค่าซ่อมโดยประมาณ · ข้อสำคัญพร้อมรูป · ปุ่มขอใบเสนอราคาซ่อม */
export function ReportDashboard({ t, lang, findings, report, photos, sectionLabel, repairHref, recheck, printHref }: {
  t: Dict; lang: "th" | "en"; findings: Finding[]; report: { summary: string; score: number; repair_min: number; repair_max: number };
  photos: Map<string, SignedMedia[]>; sectionLabel: (s: string) => string; repairHref: string | null; recheck?: boolean; printHref?: string | null;
}) {
  const rc = recheckProgress(findings);
  const counts = severityCounts(findings);
  const stats = sectionStats(findings);
  const important = findings.filter((f) => f.severity === "critical" || f.severity === "major");
  const bySection = new Map<string, Finding[]>();
  for (const f of findings) bySection.set(f.section, [...(bySection.get(f.section) ?? []), f]);
  const hasCost = report.repair_max > 0;
  return (
    <div className="space-y-5" data-testid="rep-dashboard">
      <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <ScoreGauge t={t} score={report.score} />
        <div className="space-y-3">
          <p className="whitespace-pre-line text-sm" data-testid="rep-summary">{report.summary}</p>
          <div className="rounded-xl bg-surface-2 p-3" data-testid="rep-cost">
            <p className="text-xs text-muted">{t.s12_rep_cost}</p>
            <p className="text-xl font-semibold tabular-nums">{hasCost ? `${baht(report.repair_min, lang)} – ${baht(report.repair_max, lang)}` : t.s12_rep_cost_none}</p>
            <p className="mt-1 text-xs text-muted">{t.s12_rep_cost_note}</p>
          </div>
        </div>
      </div>

      {recheck && rc.total > 0 && (rc.fixed + rc.notFixed > 0) && (
        <div className="rounded-xl border border-line p-3" data-testid="rep-recheck" data-fixed={rc.fixed} data-total={rc.total}>
          <p className="text-sm font-semibold">{fmt(t.s12_rc_progress, { fixed: rc.fixed, total: rc.total })}</p>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((rc.fixed / rc.total) * 100)}%` }} /></div>
          {rc.pending > 0 && <p className="mt-1 text-xs text-muted">{fmt(t.s12_rc_pending, { n: rc.pending })}</p>}
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <SeverityDonut t={t} counts={counts} />
        <figure data-testid="rep-sections">
          <figcaption className="text-sm font-semibold">{t.s12_rep_by_section}</figcaption>
          <ul className="mt-2 space-y-2">
            {stats.map((s) => (
              <li key={s.section} className="text-sm" data-testid="rep-section-row" data-worst={s.worst}>
                <div className="flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate">{sectionLabel(s.section)}</span><span className={`shrink-0 text-xs font-semibold ${TEXT[s.worst]}`}>{T(t, `s12_sev_${s.worst}`)}{s.count ? ` · ${s.count}` : ""}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full" style={{ width: s.worst === "ok" ? "100%" : s.worst === "minor" ? "70%" : s.worst === "major" ? "40%" : "18%", background: COLOR[s.worst] }} /></div>
              </li>
            ))}
          </ul>
        </figure>
      </div>

      {important.length > 0 && (
        <section data-testid="rep-important">
          <h3 className="font-semibold">{t.s12_rep_important}</h3>
          <ul className="mt-2 space-y-3">
            {important.map((f) => <FindingCard key={f.id} t={t} lang={lang} f={f} photos={photos.get(f.id) ?? []} sectionLabel={sectionLabel} />)}
          </ul>
        </section>
      )}

      <details className="rounded-2xl border border-line p-3" data-testid="rep-all">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">{fmt(t.s12_rep_all, { n: findings.length })}</summary>
        <div className="mt-2 space-y-4">
          {[...bySection.entries()].map(([sec, fs]) => (
            <div key={sec}><h4 className="text-sm font-semibold">{sectionLabel(sec)}</h4>
              <ul className="mt-1 space-y-2">{fs.map((f) => <FindingCard key={f.id} t={t} lang={lang} f={f} photos={photos.get(f.id) ?? []} sectionLabel={sectionLabel} compact />)}</ul>
            </div>
          ))}
        </div>
      </details>

      {repairHref && (counts.major > 0 || counts.critical > 0) && (
        <div className="rounded-2xl border border-gold bg-gold-light/30 p-4" data-testid="rep-cta">
          <p className="font-medium">{t.s12_rep_cta_text}</p>
          <Link href={repairHref} className="btn btn-primary mt-3 min-h-11" data-testid="rep-cta-link">{t.s12_rep_cta}</Link>
        </div>
      )}
      {printHref && <p><Link href={printHref} className="btn btn-outline min-h-11" data-testid="rep-print-link">{t.s12_rep_print}</Link></p>}
      <p className="text-xs text-muted">{t.s12_rep_disclaimer}</p>
    </div>
  );
}

function FindingCard({ t, lang, f, photos, sectionLabel, compact }: { t: Dict; lang: "th" | "en"; f: Finding; photos: SignedMedia[]; sectionLabel: (s: string) => string; compact?: boolean }) {
  const sev = f.severity as Severity;
  const cost = f.cost_min != null || f.cost_max != null ? (f.cost_min != null && f.cost_max != null && f.cost_min !== f.cost_max ? `${baht(f.cost_min, lang)} – ${baht(f.cost_max, lang)}` : baht((f.cost_max ?? f.cost_min) as number, lang)) : null;
  return (
    <li className="rounded-xl border border-line p-3 text-sm" data-testid="rep-finding" data-severity={sev}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>{f.title}</b>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sev === "ok" ? "border-success" : sev === "critical" ? "border-danger" : sev === "major" ? "border-warning" : "border-line"} ${TEXT[sev]} bg-surface`}>{T(t, `s12_sev_${sev}`)}</span>
      </div>
      {!compact && <p className="text-xs text-muted">{sectionLabel(f.section)}</p>}
      {f.detail && <p className="mt-1 whitespace-pre-line">{f.detail}</p>}
      {f.fix_status && <p className="mt-1 text-xs font-semibold" data-testid="rep-fix" data-fix={f.fix_status}>{f.fix_status === "fixed" ? "✔ " : "✗ "}{T(t, `s12_fix_${f.fix_status}`)}{f.fix_note ? ` — ${f.fix_note}` : ""}</p>}
      {cost && <p className="mt-1 text-xs">{t.s12_rep_cost_item}: <b>{cost}</b></p>}
      {photos.length > 0 && (
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="svc-photos">
          {photos.map((m) => <li key={m.id}><a href={m.url} target="_blank" rel="noreferrer" className="block" aria-label={m.caption ?? f.title}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={m.url} alt={m.caption ?? ""} loading="lazy" className="aspect-square w-full rounded-lg border border-line object-cover" /></a></li>)}
        </ul>
      )}
    </li>
  );
}
