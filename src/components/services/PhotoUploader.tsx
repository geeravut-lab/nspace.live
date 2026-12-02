"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";

/** ย่อรูปในเบราว์เซอร์ก่อนส่ง (ด้านยาวสุด 2000px, JPEG) ให้อยู่ใต้เพดานคำขอ ~4 MB และส่งเร็วบนเน็ตมือถือ */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.84));
    if (blob) return blob;
  } catch {}
  return file;
}

export type PendingPhoto = { id: string; url: string };

/** อัปโหลดรูปของใบงาน (ถ่ายจากกล้องมือถือได้โดยตรง) — ส่งทีละรูป ลองซ้ำเมื่อเน็ตหลุด · รูปที่ยังไม่ผูกรายงานลบได้ */
export function PhotoUploader({ t, orderId, kind, stage, refId, pending = [], label, testId = "svc-photo" }: { t: Dict; orderId: string; kind: "request" | "log" | "fix" | "inspection" | "claim" | "finding"; stage?: "before" | "during" | "after"; refId?: string; pending?: PendingPhoto[]; label?: string; testId?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true); setErr(null); setDone(0); setTotal(files.length);
    try {
      for (const f of Array.from(files).slice(0, 20)) {
        const blob = await shrink(f);
        let ok = false, last = "err_unknown";
        for (let attempt = 0; attempt < 3 && !ok; attempt++) {
          try {
            const fd = new FormData();
            fd.append("file", blob, "photo.jpg"); fd.append("kind", kind);
            if (stage) fd.append("stage", stage);
            if (refId) fd.append("refId", refId);
            const res = await fetch(`/api/services/${orderId}/media`, { method: "POST", body: fd });
            const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
            if (res.ok && j.ok) ok = true; else { last = j.error ?? "err_unknown"; if (res.status < 500) break; }
          } catch { last = "err_unknown"; }
        }
        if (!ok) { setErr(errorText(last, t)); break; }
        setDone((d) => d + 1);
      }
    } finally { setBusy(false); if (input.current) input.current.value = ""; router.refresh(); }
  }
  async function remove(id: string) {
    setBusy(true);
    try { await fetch(`/api/services/${orderId}/media?mediaId=${id}`, { method: "DELETE" }); } finally { setBusy(false); router.refresh(); }
  }
  return (
    <div data-testid={testId}>
      <label className="btn btn-outline min-h-11 cursor-pointer" aria-disabled={busy}>
        {busy ? <span className="ns-spinner size-4" aria-hidden /> : <span aria-hidden>📷</span>}
        <span>{label ?? t.s12_add_photos}</span>
        <input ref={input} type="file" accept="image/*" multiple capture="environment" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} data-testid={`${testId}-input`} />
      </label>
      {busy && total > 0 && <p className="mt-2 text-xs text-muted" role="status">{done}/{total}</p>}
      {pending.length > 0 && (
        <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6" data-testid={`${testId}-pending`}>
          {pending.map((p) => (
            <li key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-square w-full rounded-lg border border-line object-cover" />
              <button type="button" onClick={() => remove(p.id)} disabled={busy} className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-surface text-xs shadow ring-1 ring-line" aria-label={t.s12_remove_photo}>×</button>
            </li>
          ))}
        </ul>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-danger" data-testid={`${testId}-err`}>{err}</p>}
    </div>
  );
}
