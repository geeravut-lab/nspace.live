import type { Dict } from "@/lib/i18n/dict";
import type { LivingFactor, LivingResult, Surroundings } from "@/lib/living/score";

const FACTORS: LivingFactor[] = ["travel", "amenities", "flood", "noise", "condition", "burden"];
const km = (m: number | null, t: Dict) => (m == null ? t.pls_unknown : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

/** Practical Living Score — ข้อเท็จจริงล้วน (แยกจากฮวงจุ้ย): แต่ละปัจจัยแสดงที่มา/ระยะจริง ไม่มีข้อมูล = บอกว่าไม่มี ไม่เดา */
export function LivingPanel({ t, result, s, children }: { t: Dict; result: LivingResult; s: Surroundings | null; children?: React.ReactNode }) {
  return (
    <section aria-labelledby="pls-h" data-testid="living-panel">
      <h2 id="pls-h" className="gold-rule font-display text-2xl font-semibold">{t.pls_title}</h2>
      <div className="card mt-5 p-5">
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid size-24 shrink-0 place-items-center rounded-full border-4 border-primary bg-surface" data-testid="living-score">
            <div className="text-center"><div className="font-display text-3xl font-bold leading-none">{result.known ? result.score : "—"}</div><div className="text-[11px] text-muted">{result.known ? result.grade : ""}</div></div>
          </div>
          <p className="min-w-0 flex-1 text-sm text-muted">{t.pls_desc}<br />{t.pls_known}: <b className="text-ink" data-testid="living-known">{result.known}/{result.total}</b></p>
        </div>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {FACTORS.map((f) => (
            <li key={f}>
              <div className="flex items-baseline justify-between text-sm"><span className="font-medium">{t[`pls_${f}` as const]}</span><span className="tabular-nums text-muted" data-testid={`pls-${f}`}>{result.factors[f] ?? "—"}</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" role="presentation"><div className="h-full rounded-full bg-primary" style={{ width: `${result.factors[f] ?? 0}%` }} /></div>
            </li>
          ))}
        </ul>
        {s && (
          <dl className="mt-5 grid grid-cols-2 gap-2 text-sm md:grid-cols-5" data-testid="living-distances">
            {([["pls_transit", s.transit_m], ["pls_school", s.school_m], ["pls_hospital", s.hospital_m], ["pls_market", s.market_m], ["pls_park", s.park_m]] as const).map(([k, m]) => (
              <div key={k} className="rounded-xl border border-line p-2"><dt className="text-xs text-muted">{t[k]}</dt><dd className="font-semibold">{km(m, t)}</dd></div>
            ))}
          </dl>
        )}
        {children}
        <p className="mt-4 text-xs text-muted">{t.pls_source}</p>
      </div>
    </section>
  );
}
