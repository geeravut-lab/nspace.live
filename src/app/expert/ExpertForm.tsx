"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { applyExpertAction, completeConsultationAction } from "@/app/actions/experts";

const SP = ["residential", "condo", "land", "commercial", "renovation", "date_selection", "family_analysis"];
type Init = { headline: string; bio: string; specialties: string[]; fee: string; mode: string } | null;

export function ExpertForm({ t, initial }: { t: Dict; initial: Init }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState(initial ?? { headline: "", bio: "", specialties: [] as string[], fee: "1500", mode: "both" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="card grid gap-3 p-5" data-testid="expert-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await applyExpertAction({ headline: f.headline, bio: f.bio, specialties: f.specialties, feeThb: Number(f.fee), mode: f.mode }); setMsg(r.ok ? { ok: true, text: t.ex_applied } : { ok: false, text: errorText(r.code, t) }); if (r.ok) router.refresh(); }); }}>
      <label className="text-xs font-medium">{t.ex_headline}<input value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} maxLength={120} className="field mt-1" data-testid="ex-headline" required /></label>
      <label className="text-xs font-medium">{t.ex_bio}<textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={1500} rows={3} className="field mt-1" data-testid="ex-bio" /></label>
      <fieldset><legend className="text-xs font-medium">{t.ex_specialties}</legend>
        <div className="mt-1 flex flex-wrap gap-2">{SP.map((s) => <label key={s} className="flex min-h-10 items-center gap-2 rounded-full border border-line px-3 text-sm"><input type="checkbox" checked={f.specialties.includes(s)} onChange={() => setF({ ...f, specialties: f.specialties.includes(s) ? f.specialties.filter((x) => x !== s) : [...f.specialties, s] })} className="size-4 accent-[var(--c-primary)]" data-testid={`ex-sp-${s}`} />{(t as Record<string, string>)[`ex_sp_${s}`]}</label>)}</div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">{t.ex_fee}<input type="number" min={0} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} className="field mt-1" data-testid="ex-fee" /></label>
        <label className="text-xs font-medium">{t.ex_mode}<select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} className="field mt-1" data-testid="ex-mode"><option value="both">{t.ex_mode_both}</option><option value="online">{t.ex_mode_online}</option><option value="onsite">{t.ex_mode_onsite}</option></select></label>
      </div>
      <p className="text-xs text-muted">{t.ex_review_note}</p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="ex-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{initial ? t.adm_fs_save : t.ex_apply}</button>
        {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "ex-ok" : "ex-err"}>{msg.text}</p>}
      </div>
    </form>
  );
}

export function CompleteButton({ t, id }: { t: Dict; id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <button type="button" disabled={pending} className="btn btn-primary min-h-9 text-xs" data-testid="consult-complete" onClick={() => start(async () => { await completeConsultationAction(id); router.refresh(); })}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ex_complete}</button>;
}
