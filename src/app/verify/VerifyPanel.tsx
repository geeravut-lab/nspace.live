"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { createVerificationAction, deleteVerificationDocAction, submitVerificationAction } from "@/app/actions/trust";

export type VerifyItem = { id: string; subject: "identity" | "agent" | "title_deed"; listingId: string | null; status: "draft" | "pending" | "verified" | "rejected"; reference: string; docs: number; note: string | null };
type Listing = { id: string; title: string; verified: boolean };

function Request({ t, v, listingTitle }: { t: Dict; v: VerifyItem; listingTitle?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [ref, setRef] = useState(v.reference);
  const input = useRef<HTMLInputElement>(null);
  const editable = v.status === "draft" || v.status === "rejected";

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", f);
      const res = await fetch(`/api/verifications/${v.id}/docs`, { method: "POST", body: fd });
      if (!res.ok) { setError(errorText(((await res.json().catch(() => ({}))) as { error?: string }).error, t)); break; }
    }
    setUploading(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }
  const title = v.subject === "identity" ? t.vf_identity : v.subject === "agent" ? t.vf_agent : `${t.vf_title_deed}: ${listingTitle ?? ""}`;
  return (
    <li className="card p-4" data-testid="verification" data-subject={v.subject} data-status={v.status}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">{title}</p>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary" data-testid="vf-status">{t[`vf_status_${v.status}` as const]}</span>
      </div>
      {v.note && v.status === "rejected" && <p className="mt-1 text-sm text-danger" data-testid="vf-note">{t.vf_reject_note}: {v.note}</p>}
      <p className="mt-1 text-xs text-muted">{t.vf_files}: <b data-testid="vf-doc-count">{v.docs}</b></p>
      {editable && (
        <div className="mt-3 space-y-3">
          <label className="block text-xs font-medium">{t.vf_ref}<input value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} className="field mt-1" data-testid="vf-ref" /></label>
          <label className="block text-xs font-medium">{t.vf_upload}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={(e) => void upload(e.target.files)} disabled={uploading} className="mt-1 block w-full text-sm" data-testid="vf-file" />
          </label>
          {uploading && <p className="flex items-center gap-2 text-xs text-muted"><span className="ns-spinner size-4" aria-hidden />…</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending || uploading || v.docs === 0} data-testid="vf-submit"
              onClick={() => start(async () => { const r = await submitVerificationAction(v.id, ref); if (!r.ok) return setError(errorText(r.code, t)); setError(null); router.refresh(); })}>
              {pending && <span className="ns-spinner size-4" aria-hidden />}{t.vf_submit}
            </button>
            {v.docs > 0 && (
              <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="vf-clear"
                onClick={() => start(async () => { const r = await deleteAllDocs(v.id); if (!r.ok) setError(errorText(r.code, t)); router.refresh(); })}>{t.vf_remove_doc}</button>
            )}
          </div>
        </div>
      )}
      {error && <p role="note" className="mt-2 text-sm text-danger" data-testid="vf-error">{error}</p>}
    </li>
  );
}

// ลบไฟล์ทั้งหมดของคำขอ (ใช้ path จากเซิร์ฟเวอร์: client ไม่รู้ path จึงให้ server ลบทีละไฟล์ผ่าน action ที่อ่านรายการเอง)
async function deleteAllDocs(id: string) {
  return deleteVerificationDocAction(id, "*");
}

export function VerifyPanel({ t, items, listings, identityDone, agentDone }: { t: Dict; items: VerifyItem[]; listings: Listing[]; identityDone: boolean; agentDone: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [listingId, setListingId] = useState("");
  const create = (subject: "identity" | "agent" | "title_deed", lid?: string) => start(async () => {
    const r = await createVerificationAction({ subject, listingId: lid });
    if (!r.ok) return setError(errorText(r.code, t));
    setError(null);
    router.refresh();
  });
  const has = (s: string, lid?: string | null) => items.some((i) => i.subject === s && (lid ? i.listingId === lid : true) && (i.status === "draft" || i.status === "pending"));
  const titleOf = (id: string | null) => listings.find((l) => l.id === id)?.title;
  return (
    <div className="space-y-6" data-testid="verify-panel">
      <div className="flex flex-wrap gap-2">
        {!identityDone && !has("identity") && <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="vf-start-identity" onClick={() => create("identity")}>{t.vf_identity}</button>}
        {!agentDone && !has("agent") && <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="vf-start-agent" onClick={() => create("agent")}>{t.vf_agent}</button>}
      </div>
      {identityDone && <p className="flex items-center gap-2 text-sm text-success" data-testid="vf-identity-done"><BadgeCheck aria-hidden className="size-5" />{t.badge_identity}</p>}
      {agentDone && <p className="flex items-center gap-2 text-sm text-success"><BadgeCheck aria-hidden className="size-5" />{t.badge_agent}</p>}
      {listings.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-56 flex-1 text-sm font-medium">{t.vf_title_deed}
            <select value={listingId} onChange={(e) => setListingId(e.target.value)} className="field mt-1" data-testid="vf-listing"><option value="">{t.vf_pick_listing}</option>{listings.filter((l) => !l.verified).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select>
          </label>
          <button type="button" className="btn btn-outline min-h-11" disabled={pending || !listingId || has("title_deed", listingId)} data-testid="vf-start-title" onClick={() => create("title_deed", listingId)}>{t.vf_start}</button>
        </div>
      )}
      {error && <p role="note" className="text-sm text-danger" data-testid="vf-start-error">{error}</p>}
      {items.length === 0 ? <p className="card p-6 text-center text-muted" data-testid="vf-none">{t.vf_none}</p> : (
        <ul className="space-y-3">{items.map((v) => <Request key={v.id} t={t} v={v} listingTitle={titleOf(v.listingId)} />)}</ul>
      )}
      <p className="text-xs text-muted">{t.vf_privacy}</p>
    </div>
  );
}
