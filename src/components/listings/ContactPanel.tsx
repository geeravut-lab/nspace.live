"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { lbl } from "@/lib/listings/labels";
import { reportListingAction, requestViewingAction, startChatAction, submitOfferAction } from "@/app/actions/engage";

type Tab = "chat" | "view" | "offer" | "report";
const REASONS = ["fraud", "wrong_info", "already_sold", "duplicate", "inappropriate", "other"] as const;

/** กล่องติดต่อเจ้าของ: แชต · นัดชม · เสนอราคา · แจ้งประกาศ — ตัดสินสิทธิ์ที่ server ทุก action (ปุ่มนี้แค่ทางเข้า) */
export function ContactPanel({ t, listingId, slug, signedIn, isOwner, open, offerTypes }: { t: Dict; listingId: string; slug: string; signedIn: boolean; isOwner: boolean; open: boolean; offerTypes: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<Tab>("chat");
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<"onsite" | "video">("onsite");
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [offerType, setOfferType] = useState(offerTypes[0] ?? "sale");
  const [amount, setAmount] = useState("");
  const [offerMsg, setOfferMsg] = useState("");
  const [reason, setReason] = useState<(typeof REASONS)[number]>("fraud");
  const [detail, setDetail] = useState("");
  const [result, setResult] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [minLocal] = useState(() => new Date(Date.now() + 2 * 3600_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));

  if (isOwner) return <p className="text-sm text-muted" data-testid="contact-own">{t.ct_own}</p>;
  if (!open) return <p className="text-sm text-muted" data-testid="contact-closed">{t.ct_closed}</p>;
  if (!signedIn)
    return (
      <div data-testid="contact-signin">
        <p className="text-sm text-muted">{t.ct_signin}</p>
        <Link href={`/login?next=${encodeURIComponent(`/p/${slug}`)}`} className="btn btn-primary mt-3 w-full">{t.navLogin}</Link>
      </div>
    );

  const done = (okText: string, after?: () => void) => (r: { ok: boolean; code?: string }) => {
    if (!r.ok) return setResult({ kind: "err", text: errorText(r.code, t) });
    setResult({ kind: "ok", text: okText });
    after?.();
    router.refresh();
  };
  const tabs: [Tab, string][] = [["chat", t.ct_tab_chat], ["view", t.ct_tab_view], ["offer", t.ct_tab_offer], ["report", t.ct_tab_report]];

  return (
    <div data-testid="contact-panel">
      <div role="tablist" aria-label={t.ct_title} className="mb-3 flex gap-1 overflow-x-auto rounded-full bg-surface-2 p-1">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-nobusy="true" data-testid={`ct-tab-${k}`} onClick={() => { setTab(k); setResult(null); }}
            className={`min-h-10 flex-1 shrink-0 rounded-full px-3 text-xs font-medium ${tab === k ? "bg-primary text-on-primary" : ""}`}>{label}</button>
        ))}
      </div>

      {tab === "chat" && (
        <form onSubmit={(e) => { e.preventDefault(); start(async () => done(t.ct_sent, () => setMsg(""))(await startChatAction(listingId, msg))); }} className="space-y-3">
          <label className="block text-sm font-medium">{t.ct_message}<textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} maxLength={2000} className="field mt-1" data-testid="ct-message" /></label>
          <button type="submit" className="btn btn-primary w-full" disabled={pending || !msg.trim()} data-testid="ct-send">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_send}</button>
          {result?.kind === "ok" && <Link href="/messages" className="block text-sm font-medium text-primary hover:underline" data-testid="ct-open-messages">{t.msg_title} →</Link>}
        </form>
      )}

      {tab === "view" && (
        <form onSubmit={(e) => { e.preventDefault(); start(async () => done(t.ct_sent, () => setNote(""))(await requestViewingAction({ listingId, kind, startsAt: new Date(when).toISOString(), note }))); }} className="space-y-3">
          <label className="block text-sm font-medium">{t.ct_view_kind}
            <select value={kind} onChange={(e) => setKind(e.target.value as "onsite" | "video")} className="field mt-1" data-testid="ct-view-kind"><option value="onsite">{t.ct_view_onsite}</option><option value="video">{t.ct_view_video}</option></select>
          </label>
          <label className="block text-sm font-medium">{t.ct_view_when}<input type="datetime-local" required min={minLocal} value={when} onChange={(e) => setWhen(e.target.value)} className="field mt-1" data-testid="ct-view-when" /></label>
          <label className="block text-sm font-medium">{t.ct_view_note}<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="field mt-1" /></label>
          <button type="submit" className="btn btn-primary w-full" disabled={pending || !when} data-testid="ct-view-submit">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_view_request}</button>
          {result?.kind === "ok" && <Link href="/viewings" className="block text-sm font-medium text-primary hover:underline">{t.vw_title} →</Link>}
        </form>
      )}

      {tab === "offer" && (
        <form onSubmit={(e) => { e.preventDefault(); start(async () => done(t.ct_sent, () => { setAmount(""); setOfferMsg(""); })(await submitOfferAction({ listingId, offerType, amount: Number(amount.replace(/,/g, "")), message: offerMsg }))); }} className="space-y-3">
          <label className="block text-sm font-medium">{t.ct_offer_type}
            <select value={offerType} onChange={(e) => setOfferType(e.target.value)} className="field mt-1" data-testid="ct-offer-type">{offerTypes.map((o) => <option key={o} value={o}>{lbl(t, "offer_", o).split(" (")[0]}</option>)}</select>
          </label>
          <label className="block text-sm font-medium">{t.ct_offer_amount}<input inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} className="field mt-1" data-testid="ct-offer-amount" /></label>
          <label className="block text-sm font-medium">{t.ct_message}<input value={offerMsg} maxLength={500} onChange={(e) => setOfferMsg(e.target.value)} className="field mt-1" /></label>
          <p className="text-xs text-muted">{t.ct_offer_note}</p>
          <button type="submit" className="btn btn-primary w-full" disabled={pending || !amount} data-testid="ct-offer-submit">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_offer_submit}</button>
          {result?.kind === "ok" && <Link href="/offers" className="block text-sm font-medium text-primary hover:underline">{t.of_title} →</Link>}
        </form>
      )}

      {tab === "report" && (
        <form onSubmit={(e) => { e.preventDefault(); start(async () => done(t.ct_report_done)(await reportListingAction({ listingId, reason, detail }))); }} className="space-y-3">
          <label className="block text-sm font-medium">{t.ct_report_reason}
            <select value={reason} onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])} className="field mt-1" data-testid="ct-report-reason">{REASONS.map((r) => <option key={r} value={r}>{t[`rr_${r}` as const]}</option>)}</select>
          </label>
          <label className="block text-sm font-medium">{t.ct_message}<textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={2} maxLength={500} className="field mt-1" /></label>
          <button type="submit" className="btn btn-outline w-full" disabled={pending} data-testid="ct-report-submit">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_report_submit}</button>
        </form>
      )}

      {result && <p role="note" className={`mt-3 text-sm ${result.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={result.kind === "ok" ? "ct-ok" : "ct-error"}>{result.text}</p>}
    </div>
  );
}
