"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { adminSetExpertStatusAction, adminUpdateExpertAction } from "@/app/actions/experts";

const SP = ["residential", "condo", "land", "commercial", "renovation", "date_selection", "family_analysis"];
export type ExpertInit = { headline: string; bio: string; specialties: string[]; fee: string; mode: string; commission: string; status: string };

/** แอดมินแก้โปรไฟล์ซินแสได้ทุกสถานะ + เปลี่ยนสถานะ (ระงับ/อนุมัติใหม่) */
export function ExpertAdminEdit({ t, userId, initial }: { t: Dict; userId: string; initial: ExpertInit }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const tt = t as Record<string, string>;
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>, okText: string) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: errorText(r.code ?? "err_unknown", t) });
      if (r.ok) router.refresh();
    });
  return (
    <div className="mt-3 border-t border-line pt-3">
      <button type="button" data-nobusy="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="btn btn-outline min-h-10 text-sm" data-testid="expert-edit-toggle">{t.ex_adm_edit}</button>
      {open && (
        <form className="mt-3 grid gap-3" data-testid="expert-admin-form" onSubmit={(e) => { e.preventDefault(); run(() => adminUpdateExpertAction(userId, { headline: f.headline, bio: f.bio, specialties: f.specialties, feeThb: Number(f.fee), mode: f.mode, commissionPct: Number(f.commission) }), t.ex_adm_saved); }}>
          <label className="text-xs font-medium">{t.ex_headline}<input value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} maxLength={120} className="field mt-1" data-testid="adm-ex-headline" required /></label>
          <label className="text-xs font-medium">{t.ex_bio}<textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={1500} rows={3} className="field mt-1" data-testid="adm-ex-bio" /></label>
          <fieldset><legend className="text-xs font-medium">{t.ex_specialties}</legend>
            <div className="mt-1 flex flex-wrap gap-2">{SP.map((s) => <label key={s} className="flex min-h-10 items-center gap-2 rounded-full border border-line px-3 text-sm"><input type="checkbox" checked={f.specialties.includes(s)} onChange={() => setF({ ...f, specialties: f.specialties.includes(s) ? f.specialties.filter((x) => x !== s) : [...f.specialties, s] })} className="size-4 accent-[var(--c-primary)]" />{tt[`ex_sp_${s}`]}</label>)}</div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium">{t.ex_fee}<input type="number" min={0} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} className="field mt-1" data-testid="adm-ex-fee" /></label>
            <label className="text-xs font-medium">{t.ex_adm_commission}<input type="number" min={0} max={60} step="0.5" value={f.commission} onChange={(e) => setF({ ...f, commission: e.target.value })} className="field mt-1" data-testid="adm-ex-commission" /></label>
            <label className="text-xs font-medium">{t.ex_mode}<select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} className="field mt-1"><option value="both">{t.ex_mode_both}</option><option value="online">{t.ex_mode_online}</option><option value="onsite">{t.ex_mode_onsite}</option></select></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="adm-ex-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
            {initial.status !== "approved" && <button type="button" disabled={pending} onClick={() => run(() => adminSetExpertStatusAction(userId, "approved"), t.ex_adm_saved)} className="btn btn-outline min-h-11" data-testid="adm-ex-approve">{t.pay_approve}</button>}
            {initial.status !== "rejected" && <button type="button" disabled={pending} onClick={() => run(() => adminSetExpertStatusAction(userId, "rejected"), t.ex_adm_saved)} className="btn btn-outline min-h-11" data-testid="adm-ex-suspend">{t.ex_adm_suspend}</button>}
          </div>
          {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "adm-ex-ok" : "adm-ex-err"}>{msg.text}</p>}
        </form>
      )}
    </div>
  );
}
