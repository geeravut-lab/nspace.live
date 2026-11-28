"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinus, UserPlus } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { grantAdminAction, revokeAdminAction } from "@/app/actions/admin-users";

type Row = { id: string; email: string | null; isOwner: boolean; isMe: boolean };

export function AdminsPanel({ t, rows }: { t: Dict; rows: Row[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : (r.code ?? "err_unknown"));
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-6">
      <ul className="card divide-y divide-line" data-testid="admin-list">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate font-medium" data-testid="admin-email">{r.email ?? t.adminNoEmail}</p>
              <p className="mt-0.5 flex gap-2 text-xs">
                {r.isOwner && <span className="rounded-full bg-gold-light/60 px-2 py-0.5 font-semibold text-navy">{t.adminOwnerBadge}</span>}
                {r.isMe && <span className="rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">{t.adminYouBadge}</span>}
              </p>
            </div>
            {!r.isOwner && !r.isMe && (
              <button type="button" disabled={pending} data-testid={`revoke-${r.email ?? r.id}`} onClick={() => run(() => revokeAdminAction(r.id))} className="btn btn-ghost min-h-10 px-4 text-sm">
                <UserMinus aria-hidden className="size-4" />
                {t.adminRevoke}
              </button>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={(e) => { e.preventDefault(); const email = String(new FormData(e.currentTarget).get("email") ?? ""); run(() => grantAdminAction(email)); }} className="card space-y-3 p-5" noValidate>
        <label className="block text-sm font-medium">
          {t.adminAddLabel}
          <input name="email" type="email" required className="field mt-1" data-testid="admin-add-email" />
        </label>
        <button disabled={pending} className="btn btn-primary" data-testid="admin-add">
          {pending ? <span className="ns-spinner" aria-hidden /> : <UserPlus aria-hidden className="size-4" />}
          {t.adminAddButton}
        </button>
      </form>
      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="admin-error">{errorText(error, t)}</p>}
    </div>
  );
}
