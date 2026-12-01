import Link from "next/link";
import type { ReactNode } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";

/** แท็บของหมวดสถิติ */
export function AnalyticsTabs({ t, active }: { t: Dict; active: "overview" | "usage" | "market" }) {
  const tabs = [["overview", "/admin/analytics", t.u11_tab_overview], ["usage", "/admin/analytics/usage", t.u11_tab_usage], ["market", "/admin/analytics/market", t.u11_tab_market]] as const;
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="analytics" data-testid="an-tabs">
      {tabs.map(([k, href, label]) => <Link key={k} href={href} aria-current={k === active ? "page" : undefined} className={`btn min-h-11 ${k === active ? "btn-primary" : "btn-outline"}`} data-testid={`an-tab-${k}`}>{label}</Link>)}
    </nav>
  );
}

export function RangeNav({ t, base, days, params }: { t: Dict; base: string; days: number; params: Record<string, string> }) {
  return (
    <nav className="mb-4 flex flex-wrap items-center gap-2" aria-label={t.u11_range} data-testid="us-range">
      <span className="text-sm text-muted">{t.u11_range}</span>
      {[7, 30, 90, 365].map((d) => {
        const q = new URLSearchParams({ ...params, days: String(d) }).toString();
        return <Link key={d} href={`${base}?${q}`} aria-current={d === days ? "page" : undefined} className={`btn min-h-10 text-sm ${d === days ? "btn-primary" : "btn-outline"}`} data-testid={`us-days-${d}`}>{fmt(t.u11_days_n, { n: d })}</Link>;
      })}
    </nav>
  );
}

/** หัวตาราง: ชื่อ + สลับเรียง มาก→น้อย / น้อย→มาก + ส่งออก CSV */
export function SectionHead({ t, title, note, base, param, dir, params, exportHref, testId }: { t: Dict; title: string; note?: string; base: string; param: string; dir: "asc" | "desc"; params: Record<string, string>; exportHref: string; testId: string }) {
  const href = (d: "asc" | "desc") => `${base}?${new URLSearchParams({ ...params, [param]: d }).toString()}`;
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2" data-testid={`${testId}-controls`}>
        <span className="text-xs text-muted">{t.u11_sort}</span>
        {(["desc", "asc"] as const).map((d) => (
          <Link key={d} href={href(d)} aria-current={d === dir ? "true" : undefined} className={`btn min-h-9 px-3 text-xs ${d === dir ? "btn-primary" : "btn-outline"}`} data-testid={`${testId}-${d}`}>{d === "desc" ? t.u11_sort_desc : t.u11_sort_asc}</Link>
        ))}
        <a href={exportHref} className="btn btn-outline min-h-9 px-3 text-xs" data-nobusy="true" data-testid={`${testId}-csv`}>{t.u11_csv}</a>
      </div>
    </div>
  );
}

export function DataTable({ head, rows, empty, testId, minWidth = 520 }: { head: { label: string; right?: boolean }[]; rows: ReactNode[][]; empty: string; testId: string; minWidth?: number }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={testId}>
      <table className="w-full text-left text-sm" style={{ minWidth }} data-testid={testId}>
        <thead className="bg-surface-2 text-xs text-muted"><tr>{head.map((h) => <th key={h.label} className={`p-3 ${h.right ? "text-right" : ""}`}>{h.label}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length} className="p-4 text-muted">{empty}</td></tr>}
          {rows.map((r, i) => <tr key={i} className="border-t border-line" data-row={i}>{r.map((c, j) => <td key={j} className={`p-3 ${head[j]?.right ? "text-right tabular-nums" : ""}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
