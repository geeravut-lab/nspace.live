"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { cancelPaymentAction } from "@/app/actions/pay";

export function SlipForm({ t, paymentId }: { t: Dict; paymentId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = input.current?.files?.[0];
    if (!f) return setErr(t.pay_pick_slip);
    setBusy(true); setErr(null);
    try {
      const fd = new FormData(); fd.append("file", f);
      const res = await fetch(`/api/payments/${paymentId}/slip`, { method: "POST", body: fd });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !j.ok) setErr(errorText(j.error ?? "err_unknown", t)); else router.refresh();
    } finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true);
    const r = await cancelPaymentAction(paymentId);
    setBusy(false);
    if (r.ok) router.push("/payments"); else setErr(errorText(r.code, t));
  }
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="slip-form">
      <label className="block text-sm font-medium">{t.pay_upload}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="field mt-1" data-testid="slip-file" />
      </label>
      <p className="text-xs text-muted">{t.pay_upload_hint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary min-h-11" data-testid="slip-submit">{busy && <span className="ns-spinner size-4" aria-hidden />}{t.pay_submit}</button>
        <button type="button" disabled={busy} onClick={cancel} className="btn btn-outline min-h-11" data-testid="pay-cancel">{t.pay_cancel}</button>
      </div>
      {err && <p role="alert" className="text-sm text-danger" data-testid="slip-err">{err}</p>}
    </form>
  );
}
