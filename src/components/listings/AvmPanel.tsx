import { formatThb } from "@/lib/listings/format";
import { fmt, type Dict } from "@/lib/i18n/dict";
import type { AvmResult } from "@/lib/avm";

export function AvmPanel({ t, lang, r }: { t: Dict; lang: "th" | "en"; r: AvmResult }) {
  const T = t as Record<string, string>;
  return (
    <section className="card p-5" aria-label={t.avm_title} data-testid="avm" data-confidence={r.confidence} data-position={r.position ?? ""}>
      <h2 className="font-display text-2xl font-semibold">{t.avm_title}</h2>
      <p className="mt-2 font-display text-3xl font-bold" data-testid="avm-mid">{formatThb(r.mid, lang)}</p>
      <p className="text-sm text-muted" data-testid="avm-range">{formatThb(r.low, lang)} – {formatThb(r.high, lang)}</p>
      {r.position && <p className="mt-2 text-sm font-medium" data-testid="avm-position">{T[`avm_pos_${r.position}`]}{r.pctVsMid != null ? ` (${r.pctVsMid > 0 ? "+" : ""}${r.pctVsMid}%)` : ""}</p>}
      <p className="mt-2 text-xs text-muted">{fmt(t.avm_basis, { n: r.n, scope: r.scope === "district" ? t.avm_scope_district : t.avm_scope_province, unit: r.unit === "sqw" ? t.d_wa : t.d_sqm })} · {T[`avm_conf_${r.confidence}`]}</p>
      <p className="mt-2 text-[11px] text-muted">{t.avm_disclaimer}</p>
    </section>
  );
}
