"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { addRoleAction, saveProfileAction, switchRoleAction } from "@/app/actions/account";

type Opt = { value: string; label: string };

export function AccountForms({ t, displayName, roles, activeRole, canAdd }: { t: Dict; displayName: string; roles: Opt[]; activeRole: string | null; canAdd: Opt[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; code?: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg(r);
      if (r.ok) router.refresh();
    });

  return (
    <div className="mt-5 space-y-6">
      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => saveProfileAction(fd)); }} className="space-y-3" data-testid="profile-form">
        <label className="block text-sm font-medium">
          {t.accountDisplayName}
          <input name="displayName" defaultValue={displayName} maxLength={80} className="field mt-1" data-testid="profile-name" />
        </label>
        <button disabled={pending} className="btn btn-primary" data-testid="profile-save">
          {pending && <span className="ns-spinner" aria-hidden />}
          {t.save}
        </button>
      </form>

      {roles.length > 0 && (
        <div>
          <p className="text-sm font-medium">{t.roleSwitch}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={t.roleSwitch}>
            {roles.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={activeRole === r.value}
                disabled={pending}
                data-testid={`switch-${r.value}`}
                onClick={() => activeRole !== r.value && run(() => switchRoleAction(r.value))}
                className={`min-h-10 rounded-full px-4 text-sm font-medium ${activeRole === r.value ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}
              >
                {r.label}
              </button>
            ))}
            {canAdd.map((r) => (
              <button key={r.value} type="button" disabled={pending} data-testid={`add-${r.value}`} onClick={() => run(() => addRoleAction(r.value))} className="min-h-10 rounded-full border border-dashed border-gold px-4 text-sm font-medium text-gold-ink hover:bg-surface-2">
                + {t.roleAdd}: {r.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t.roleAgentNote}</p>
        </div>
      )}

      {msg && (msg.ok ? (
        <p role="status" className="flex items-center gap-1.5 text-sm text-success"><CheckCircle2 aria-hidden className="size-4" />{t.saved}</p>
      ) : (
        <p role="alert" className="text-sm text-danger">{errorText(msg.code, t)}</p>
      ))}
    </div>
  );
}
