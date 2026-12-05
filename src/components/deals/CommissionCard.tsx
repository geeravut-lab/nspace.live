"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, fmt, type Dict } from "@/lib/i18n/dict";
import { saveCommissionAction, withdrawCommissionAction } from "@/app/actions/deals";

export type CommissionCurrent = { kind: string; value: number; tailDays: number; status: string; signedName: string; signedAt: string } | null;
export type CommissionLimits = { salePctMin: number; salePctMax: number; salePctDefault: number; rentMonthsMin: number; rentMonthsMax: number; rentMonthsDefault: number; tailDaysDefault: number; tailDaysMax: number };

/** เจ้าของตั้ง "ค่านายหน้าสำเร็จรูป" ต่อประกาศ + ลงนามรับ (พิมพ์ชื่อ) — ไม่มีค่าใช้จ่ายล่วงหน้า จ่ายเมื่อดีลสำเร็จ */
export function CommissionCard({ t, lang, listingId, dealKinds, current, limits, hasActiveDeal }: {
  t: Dict; lang: "th" | "en"; listingId: string; dealKinds: ("sale" | "rent")[]; current: CommissionCurrent; limits: CommissionLimits; hasActiveDeal: boolean;
}) {
  const router = useRouter();
  const kinds = [...(dealKinds.includes("sale") ? ["pct"] : []), ...(dealKinds.includes("rent") ? ["rent_months"] : []), "fixed"] as const;
  const active = current?.status === "active" ? current : null;
  const [kind, setKind] = useState<string>(active?.kind ?? kinds[0]);
  const defVal = (k: string) => (k === "pct" ? limits.salePctDefault : k === "rent_months" ? limits.rentMonthsDefault : 50000);
  const [value, setValue] = useState(String(active?.value ?? defVal(kind)));
  const [tail, setTail] = useState(String(active?.tailDays ?? limits.tailDaysDefault));
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const range = kind === "pct" ? `${limits.salePctMin}–${limits.salePctMax} %` : kind === "rent_months" ? `${limits.rentMonthsMin}–${limits.rentMonthsMax}` : "≤ 100,000,000";
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>, okText: string) => start(async () => {
    const r = await fn();
    if (!r.ok) return setMsg({ ok: false, text: errorText(r.code, t) });
    setMsg({ ok: true, text: okText });
    router.refresh();
  });
  return (
    <section className="card mx-auto mt-6 max-w-3xl p-4 md:p-5" aria-labelledby="dl-cc-title" data-testid="commission-card">
      <h2 id="dl-cc-title" className="font-semibold">{t.dl_cc_title}</h2>
      <p className="mt-1 text-sm text-muted">{t.dl_cc_desc}</p>
      {active && (
        <p className="mt-3 rounded-xl bg-primary-soft px-3 py-2 text-sm" data-testid="commission-active">
          {fmt(t.dl_cc_active, { terms: `${active.value.toLocaleString(lang === "th" ? "th-TH" : "en-US")} ${t[`dl_unit_${active.kind}` as keyof Dict] as string}`, tail: active.tailDays, name: active.signedName })}
        </p>
      )}
      {current?.status === "withdrawn" && <p className="mt-3 text-sm text-muted" data-testid="commission-withdrawn">{t.dl_cc_withdrawn}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">{t.dl_cc_kind}
          <select className="field mt-1" value={kind} onChange={(e) => { setKind(e.target.value); setValue(String(defVal(e.target.value))); }} data-testid="cc-kind" disabled={pending}>
            {kinds.map((k) => <option key={k} value={k}>{t[`dl_kind_${k}` as keyof Dict] as string}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">{t.dl_cc_value}
          <input className="field mt-1" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} data-testid="cc-value" disabled={pending} />
          <span className="text-xs font-normal text-muted">{fmt(t.dl_cc_range, { range })}</span>
        </label>
        <label className="text-sm font-medium">{t.dl_cc_tail}
          <input className="field mt-1" inputMode="numeric" value={tail} onChange={(e) => setTail(e.target.value)} data-testid="cc-tail" disabled={pending} />
          <span className="text-xs font-normal text-muted">{fmt(t.dl_cc_tail_hint, { min: 30, max: limits.tailDaysMax })}</span>
        </label>
      </div>
      <p className="mt-3 rounded-xl bg-surface-2 p-3 text-xs text-muted" data-testid="commission-terms">{t.dl_cc_terms}</p>
      <label className="mt-3 block text-sm font-medium">{t.dl_cc_sign}
        <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" data-testid="cc-sign" disabled={pending} />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary min-h-10" disabled={pending || !name.trim()} data-testid="cc-save"
          onClick={() => run(() => saveCommissionAction({ listingId, kind, value: Number(value.replace(/,/g, "")), tailDays: Number(tail), signerName: name }), t.dl_cc_saved)}>
          {pending && <span className="ns-spinner size-4" aria-hidden />}{active ? t.dl_cc_update : t.dl_cc_save}
        </button>
        {active && (
          <button type="button" className="btn btn-outline min-h-10" disabled={pending || hasActiveDeal} data-testid="cc-withdraw" title={hasActiveDeal ? t.err_deal_active : undefined}
            onClick={() => run(() => withdrawCommissionAction(listingId), t.dl_cc_withdrawn)}>
            {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_cc_withdraw}
          </button>
        )}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-primary" : "text-danger"}`} data-testid="cc-msg">{msg.text}</p>}
    </section>
  );
}
