"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { RELATIONS, type BuyerProfile, type Member } from "@/lib/fengshui/profile-schema";
import { deleteBuyerProfileAction, saveBuyerProfileAction } from "@/app/actions/match";

const emptyMember = (): Member => ({ nickname: "", relation: "spouse", birth_date: "", gender: "female" });

export function ProfileForm({ t, initial, piiReady }: { t: Dict; initial: BuyerProfile | null; piiReady: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [birth, setBirth] = useState(initial?.birth_date ?? "");
  const [time, setTime] = useState(initial?.birth_time ?? "");
  const [gender, setGender] = useState<"male" | "female">(initial?.gender ?? "male");
  const [purpose, setPurpose] = useState<"live" | "invest">(initial?.purpose ?? "live");
  const [members, setMembers] = useState<Member[]>(initial?.members ?? []);
  const [consent, setConsent] = useState(Boolean(initial));
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const setMember = (i: number, patch: Partial<Member>) => setMembers((m) => m.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  // onSubmit (ไม่ใช้ action) กันฟอร์ม React 19 รีเซ็ตช่องหลังส่ง
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const r = await saveBuyerProfileAction({ birth_date: birth, birth_time: time || null, gender, purpose, members }, consent);
      if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
      setMsg({ kind: "ok", text: t.match_saved });
      router.refresh();
    });
  }
  function remove() {
    if (!window.confirm(t.match_delete_confirm)) return;
    start(async () => {
      const r = await deleteBuyerProfileAction();
      if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
      setBirth(""); setTime(""); setMembers([]); setConsent(false);
      setMsg({ kind: "ok", text: t.match_saved });
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-5 md:p-6" data-testid="profile-form">
      <h2 className="font-semibold">{t.match_profile_title}</h2>
      {!piiReady && <p role="note" className="rounded-xl bg-warning/15 px-3 py-2 text-sm text-warning" data-testid="pii-off">{t.match_pii_off}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">{t.match_birth}<input type="date" required value={birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirth(e.target.value)} className="field mt-1" data-testid="pf-birth" /></label>
        <label className="block text-sm font-medium">{t.match_birth_time}<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field mt-1" data-testid="pf-time" /></label>
        <label className="block text-sm font-medium">{t.match_gender}
          <select value={gender} onChange={(e) => setGender(e.target.value as "male" | "female")} className="field mt-1" data-testid="pf-gender"><option value="male">{t.match_gender_male}</option><option value="female">{t.match_gender_female}</option></select>
        </label>
        <label className="block text-sm font-medium">{t.match_purpose}
          <select value={purpose} onChange={(e) => setPurpose(e.target.value as "live" | "invest")} className="field mt-1" data-testid="pf-purpose"><option value="live">{t.match_purpose_live}</option><option value="invest">{t.match_purpose_invest}</option></select>
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between"><p className="text-sm font-medium">{t.match_members}</p>
          {members.length < 8 && <button type="button" data-nobusy="true" className="btn btn-outline min-h-10 px-3 text-sm" onClick={() => setMembers((m) => [...m, emptyMember()])} data-testid="pf-add-member"><Plus aria-hidden className="size-4" />{t.match_add_member}</button>}
        </div>
        <ul className="mt-3 space-y-3">
          {members.map((m, i) => (
            <li key={i} className="grid gap-3 rounded-2xl border border-line p-3 sm:grid-cols-2" data-testid="pf-member">
              <label className="block text-xs font-medium">{t.match_nickname}<input required maxLength={30} value={m.nickname} onChange={(e) => setMember(i, { nickname: e.target.value })} className="field mt-1" /></label>
              <label className="block text-xs font-medium">{t.match_relation}
                <select value={m.relation} onChange={(e) => setMember(i, { relation: e.target.value as Member["relation"] })} className="field mt-1">{RELATIONS.map((r) => <option key={r} value={r}>{t[`rel_${r}` as const]}</option>)}</select>
              </label>
              <label className="block text-xs font-medium">{t.match_birth}<input type="date" required value={m.birth_date} onChange={(e) => setMember(i, { birth_date: e.target.value })} className="field mt-1" /></label>
              <label className="block text-xs font-medium">{t.match_gender}
                <select value={m.gender} onChange={(e) => setMember(i, { gender: e.target.value as "male" | "female" })} className="field mt-1"><option value="male">{t.match_gender_male}</option><option value="female">{t.match_gender_female}</option></select>
              </label>
              <button type="button" data-nobusy="true" onClick={() => setMembers((arr) => arr.filter((_, k) => k !== i))} className="inline-flex min-h-9 items-center gap-1 text-xs text-muted sm:col-span-2"><Trash2 aria-hidden className="size-3.5" />{t.match_remove}</button>
            </li>
          ))}
        </ul>
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" data-testid="pf-consent" />
        <span>{t.match_consent}</span>
      </label>

      {msg && <p role="note" data-testid={msg.kind === "ok" ? "pf-ok" : "pf-error"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending || !consent || !piiReady} data-testid="pf-save">
          {pending && <span className="ns-spinner size-4" aria-hidden />}{t.match_save}
        </button>
        {initial && <button type="button" className="btn btn-outline min-h-11 text-danger" disabled={pending} onClick={remove} data-testid="pf-delete">{t.match_delete}</button>}
      </div>
    </form>
  );
}
