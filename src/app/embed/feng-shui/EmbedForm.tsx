"use client";

import { useState, useTransition } from "react";
import { embedAnalyzeAction } from "@/app/actions/embed";
import { FLAGS, LAND_SHAPES } from "@/lib/fengshui/data";
import type { Dict } from "@/lib/i18n/dict";

type Props = { t: Dict; lang: "th" | "en"; session: string; brand: { name: string; color: string | null; logo: string | null; powered: boolean } };
const KINDS = ["detached_house", "townhouse", "condo", "shophouse", "land", "office", "retail", "hotel", "factory", "pool_villa"] as const;
const DIRS: [string, number][] = [["N", 0], ["NE", 45], ["E", 90], ["SE", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]];
type Result = { score: number; grade: string; confidence: number; aspects: Record<string, number | null>; strengths: { id: string; th: string; en: string }[]; warnings: { id: string; th: string; en: string }[]; remedies: { id: string; th: string; en: string; fix?: string }[]; disclaimer: { th: string; en: string } };

export function EmbedForm({ t, lang, session, brand }: Props) {
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<(typeof KINDS)[number]>("detached_house");
  const [deg, setDeg] = useState("135");
  const [year, setYear] = useState("");
  const [shape, setShape] = useState("");
  const [birth, setBirth] = useState("");
  const [gender, setGender] = useState<"male" | "female">("female");
  const [flags, setFlags] = useState<string[]>([]);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const L = (m: { th: string; en: string }) => (lang === "th" ? m.th : m.en);
  const color = brand.color ?? "#0f5c45";
  return (
    <div className="mx-auto max-w-xl p-4" style={{ ["--c-primary" as string]: color }} data-testid="embed-root">
      <header className="mb-3 flex items-center gap-3">{brand.logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={brand.logo} alt="" className="h-8 w-auto" />}<h1 className="text-lg font-semibold" data-testid="embed-brand">{brand.name}</h1></header>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setErr(null); start(async () => {
        const property = { type: kind, facing_deg: Number(deg), ...(year ? { build_year: Number(year) } : {}), ...(shape ? { land_shape: shape } : {}), flags };
        const r = await embedAnalyzeAction(session, { property, ...(birth ? { owner: { birth_date: birth, gender } } : {}) });
        if (r.ok) setRes(r.result as unknown as Result); else { setRes(null); setErr(r.code); }
      }); }}>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-medium">{t.emb_type}<select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="field mt-1" data-testid="emb-type">{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
          <label className="text-xs font-medium">{t.emb_facing}<select value={deg} onChange={(e) => setDeg(e.target.value)} className="field mt-1" data-testid="emb-facing">{DIRS.map(([n, d]) => <option key={n} value={d}>{n} ({d}°)</option>)}</select></label>
          <label className="text-xs font-medium">{t.emb_year}<input inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} className="field mt-1" data-testid="emb-year" /></label>
          <label className="text-xs font-medium">{t.emb_shape}<select value={shape} onChange={(e) => setShape(e.target.value)} className="field mt-1"><option value="">—</option>{LAND_SHAPES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label className="text-xs font-medium">{t.emb_birth}<input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} className="field mt-1" data-testid="emb-birth" /></label>
          <label className="text-xs font-medium">{t.emb_gender}<select value={gender} onChange={(e) => setGender(e.target.value as "male" | "female")} className="field mt-1"><option value="female">{t.emb_female}</option><option value="male">{t.emb_male}</option></select></label>
        </div>
        <details><summary className="min-h-10 cursor-pointer py-2 text-sm font-medium">{t.emb_flags} ({flags.length})</summary>
          <div className="max-h-56 space-y-1 overflow-auto rounded-xl border border-line p-2" tabIndex={0} role="group" aria-label={t.emb_flags}>
            {FLAGS.map((f) => <label key={f.id} className="flex min-h-9 items-start gap-2 text-xs"><input type="checkbox" checked={flags.includes(f.id)} onChange={() => setFlags((c) => (c.includes(f.id) ? c.filter((x) => x !== f.id) : [...c, f.id]))} className="mt-0.5 size-4" />{lang === "th" ? f.th : f.en}</label>)}
          </div>
        </details>
        <button type="submit" disabled={pending} className="btn btn-primary min-h-11 w-full" style={{ background: color }} data-testid="emb-go">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.emb_go}</button>
        {err && <p role="alert" className="text-sm text-danger" data-testid="emb-err">{err}</p>}
      </form>
      {res && (
        <section className="card mt-4 p-4" data-testid="emb-result" data-score={res.score}>
          <p className="text-3xl font-semibold" data-testid="emb-score">{res.score} <span className="text-base text-muted">{res.grade}</span></p>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">{Object.entries(res.aspects).map(([k, v]) => <li key={k}>{k}: {v ?? "—"}</li>)}</ul>
          {res.strengths.slice(0, 3).map((i) => <p key={i.id} className="mt-2 text-sm text-success">✓ {L(i)}</p>)}
          {res.warnings.slice(0, 3).map((i) => <p key={i.id} className="mt-2 text-sm text-warning">! {L(i)}</p>)}
          {res.remedies.slice(0, 3).map((i) => <p key={i.id} className="mt-2 text-xs text-muted">→ {i.fix ?? L(i)}</p>)}
          <p className="mt-3 text-[11px] text-muted">{L(res.disclaimer)}</p>
        </section>
      )}
      {brand.powered && <p className="mt-4 text-center text-[11px] text-muted" data-testid="emb-powered">Powered by NSpace.live</p>}
    </div>
  );
}
