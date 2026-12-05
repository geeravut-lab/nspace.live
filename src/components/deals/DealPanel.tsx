"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { cancelDealAction, confirmDealAction, submitClosingAction } from "@/app/actions/deals";

export type DealPanelProps = {
  t: Dict; dealId: string; role: "owner" | "buyer" | "staff"; status: string; kind: "sale" | "rent";
  evidenceCount: number; price: number | null; completedOn: string | null; buyerConfirmed: boolean; maxEvidence: number; today: string;
};

/** ปุ่มทำงานของดีล ตามบทบาท/สถานะ — ทุกปุ่มมี spinner และกันกดซ้ำ */
export function DealPanel(p: DealPanelProps) {
  const { t } = p;
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [price, setPrice] = useState(p.price ? String(p.price) : "");
  const [date, setDate] = useState(p.completedOn ?? "");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = pending || uploading;
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>, okText?: string) => start(async () => {
    const r = await fn();
    if (!r.ok) return setMsg({ ok: false, text: errorText(r.code, t) });
    setMsg(okText ? { ok: true, text: okText } : null);
    router.refresh();
  });
  async function upload(file: File) {
    setUploading(true); setMsg(null);
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch(`/api/deals/${p.dealId}/evidence`, { method: "POST", body: fd });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setMsg({ ok: false, text: errorText(j.error, t) });
      else router.refresh();
    } catch { setMsg({ ok: false, text: t.err_unknown }); } finally { setUploading(false); }
  }
  async function removeAt(i: number) {
    setUploading(true); setMsg(null);
    try {
      const res = await fetch(`/api/deals/${p.dealId}/evidence?i=${i}`, { method: "DELETE" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setMsg({ ok: false, text: errorText(j.error, t) }); else router.refresh();
    } catch { setMsg({ ok: false, text: t.err_unknown }); } finally { setUploading(false); }
  }

  const ownerOpen = p.role === "owner" && p.status === "open";
  const canCancel = (p.role === "owner" && p.status === "open") || (p.role === "staff" && ["open", "review", "invoiced"].includes(p.status));
  return (
    <div className="space-y-4" data-testid="deal-panel">
      {ownerOpen && (
        <section className="card p-4" data-testid="deal-close-form">
          <h2 className="font-semibold">{t.dl_close_title}</h2>
          <p className="mt-1 text-sm text-muted">{t.dl_close_desc}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{p.kind === "rent" ? t.dl_price_rent : t.dl_price_sale}
              <input className="field mt-1" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="deal-price" disabled={busy} />
            </label>
            <label className="text-sm font-medium">{t.dl_completed_on}
              <input className="field mt-1" type="date" max={p.today} value={date} onChange={(e) => setDate(e.target.value)} data-testid="deal-date" disabled={busy} />
            </label>
          </div>
          <div className="mt-3">
            <p className="text-sm font-medium">{t.dl_files}</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" id="deal-file" data-testid="deal-file"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} disabled={busy || p.evidenceCount >= p.maxEvidence} />
            <label htmlFor="deal-file" className={`btn btn-outline mt-1 min-h-10 cursor-pointer ${busy || p.evidenceCount >= p.maxEvidence ? "pointer-events-none opacity-60" : ""}`}>
              {uploading && <span className="ns-spinner size-4" aria-hidden />}{uploading ? t.dl_uploading : t.dl_upload}
            </label>
            <span className="ml-2 text-xs text-muted" data-testid="deal-evidence-count">{p.evidenceCount}/{p.maxEvidence}</span>
            {p.evidenceCount > 0 && (
              <ul className="mt-2 space-y-1">
                {Array.from({ length: p.evidenceCount }, (_, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm">
                    <a className="text-primary underline" href={`/api/deals/${p.dealId}/evidence?i=${i}`} target="_blank" rel="noopener noreferrer" data-testid="deal-file-link">{t.dl_view_file} #{i + 1}</a>
                    <button type="button" className="text-xs text-danger underline disabled:opacity-60" disabled={busy} onClick={() => void removeAt(i)} data-testid="deal-file-remove">{t.dl_remove}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="mt-3 block text-sm font-medium">{t.dl_note}
            <textarea className="field mt-1" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="deal-note" disabled={busy} />
          </label>
          <button type="button" className="btn btn-primary mt-3 min-h-10" disabled={busy || p.evidenceCount < 1 || !price || !date} data-testid="deal-submit"
            onClick={() => run(() => submitClosingAction({ dealId: p.dealId, price: Number(price.replace(/,/g, "")), completedOn: date, note }), t.dl_submitted)}>
            {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_submit_closing}
          </button>
        </section>
      )}

      {p.role === "buyer" && ["open", "review"].includes(p.status) && (
        <section className="card p-4" data-testid="deal-buyer-box">
          {p.buyerConfirmed ? <p className="text-sm text-primary" data-testid="deal-buyer-confirmed">{t.dl_buyer_confirmed}</p> : (
            <>
              <p className="text-sm">{t.dl_buyer_desc}</p>
              <button type="button" className="btn btn-primary mt-3 min-h-10" disabled={busy} data-testid="deal-confirm" onClick={() => run(() => confirmDealAction(p.dealId), t.dl_buyer_confirmed)}>
                {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_buyer_confirm}
              </button>
            </>
          )}
        </section>
      )}

      {canCancel && (
        <section className="card p-4">
          {!showCancel ? (
            <button type="button" className="btn btn-outline min-h-10" onClick={() => setShowCancel(true)} data-testid="deal-cancel-open" disabled={busy}>{t.dl_cancel}</button>
          ) : (
            <div className="space-y-2">
              <label className="block text-sm font-medium">{t.dl_cancel_reason}
                <input className="field mt-1" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="deal-cancel-reason" disabled={busy} />
              </label>
              <button type="button" className="btn btn-outline min-h-10 text-danger" disabled={busy || reason.trim().length < 3} data-testid="deal-cancel-confirm"
                onClick={() => run(() => cancelDealAction(p.dealId, reason))}>
                {pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_cancel_confirm}
              </button>
            </div>
          )}
        </section>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-primary" : "text-danger"}`} data-testid="deal-msg">{msg.text}</p>}
    </div>
  );
}
