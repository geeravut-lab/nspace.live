"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { cancelLiveAction, scheduleLiveAction } from "@/app/actions/takra";

export function LiveScheduler({ t, lang, listings, sessions }: { t: Dict; lang: "th" | "en"; listings: { id: string; title: string }[]; sessions: { id: string; title: string; startsAt: string; platform: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [platform, setPlatform] = useState("inapp");
  const [url, setUrl] = useState("");
  const [minLocal] = useState(() => new Date(Date.now() + 15 * 60_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  if (!listings.length) return <p className="card p-8 text-center text-muted" data-testid="lv-no-listing">{t.rm_no_listings}</p>;
  return (
    <div className="space-y-6">
      <form onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await scheduleLiveAction({ listingId, title, startsAt: new Date(when).toISOString(), platform, url }); if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) }); setMsg({ kind: "ok", text: t.match_saved }); setTitle(""); router.refresh(); }); }} className="card space-y-4 p-5" data-testid="live-form">
        <label className="block text-sm font-medium">{t.vf_pick_listing}<select value={listingId} onChange={(e) => setListingId(e.target.value)} className="field mt-1" data-testid="lv-listing">{listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <label className="block text-sm font-medium">{t.lv_session_title}<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} className="field mt-1" data-testid="lv-title" /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t.ct_view_when}<input type="datetime-local" required min={minLocal} value={when} onChange={(e) => setWhen(e.target.value)} className="field mt-1" data-testid="lv-when" /></label>
          <label className="block text-sm font-medium">{t.lv_platform}<select value={platform} onChange={(e) => setPlatform(e.target.value)} className="field mt-1" data-testid="lv-platform">{["inapp", "tiktok", "line", "facebook"].map((p) => <option key={p} value={p}>{(t as Record<string, string>)[`lv_p_${p}`]}</option>)}</select></label>
        </div>
        {platform !== "inapp" && <label className="block text-sm font-medium">{t.lv_url}<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="field mt-1" maxLength={300} data-testid="lv-url" /></label>}
        {msg && <p role="note" className={`text-sm ${msg.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={msg.kind === "ok" ? "lv-ok" : "lv-err"}>{msg.text}</p>}
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending || !title.trim() || !when} data-testid="lv-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.lv_schedule_btn}</button>
      </form>
      <ul className="space-y-2" data-testid="lv-mine">
        {sessions.map((s) => (
          <li key={s.id} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm" data-testid="lv-mine-item">
            <span><b>{s.title}</b> · {new Date(s.startsAt).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
            <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="lv-cancel" onClick={() => start(async () => { await cancelLiveAction(s.id); router.refresh(); })}>{t.vw_cancel}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
