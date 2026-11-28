"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { setSuspendedAction, setStaffAction } from "@/app/actions/admin-users";

export type UserRow = { id: string; name: string; roles: string[]; admin: boolean; suspended: boolean; reason: string | null; since: string };

function Row({ t, u }: { t: Dict; u: UserRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) => start(async () => { setErr(null); const r = await fn(); if (!r.ok) setErr(errorText(r.code ?? "err_unknown", t)); else router.refresh(); });
  const isStaff = u.roles.includes("staff");
  return (
    <li className="card p-4" data-testid="user-row" data-name={u.name}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{u.name}</p>
        {u.admin && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[11px]">admin</span>}
        {u.roles.map((r) => <span key={r} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px]">{r}</span>)}
        {u.suspended && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] text-danger" data-testid="user-suspended">{t.usr_suspended}</span>}
        <span className="ml-auto text-xs text-muted">{u.since}</span>
      </div>
      {u.suspended && u.reason && <p className="mt-1 text-xs text-muted">{t.usr_reason}: {u.reason}</p>}
      {!u.admin && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {!u.suspended && <label className="text-xs">{t.usr_reason}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} className="field mt-1 w-56" data-testid="user-reason" /></label>}
          <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid={u.suspended ? "user-restore" : "user-suspend"} onClick={() => run(() => setSuspendedAction(u.id, !u.suspended, reason))}>
            {pending && <span className="ns-spinner size-4" aria-hidden />}{u.suspended ? t.usr_restore : t.usr_suspend}
          </button>
          <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="user-staff" onClick={() => run(() => setStaffAction(u.id, !isStaff))}>
            {pending && <span className="ns-spinner size-4" aria-hidden />}{isStaff ? t.usr_staff_off : t.usr_staff_on}
          </button>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
    </li>
  );
}
export function UsersTable({ t, users }: { t: Dict; users: UserRow[] }) {
  return <ul className="space-y-3" data-testid="users">{users.map((u) => <Row key={u.id} t={t} u={u} />)}</ul>;
}
