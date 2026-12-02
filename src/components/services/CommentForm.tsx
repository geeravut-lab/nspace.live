"use client";

import { useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { postCommentAction } from "@/app/actions/services";
import { Btn, Err, useAct } from "./ui";

/** เขียนข้อความ/คำถามถึงอีกฝ่ายในใบงาน (ผูกกับรูป/รายงานได้) — ก่อนเซ็นสัญญาเบอร์โทร/ไลน์/ลิงก์จะถูกซ่อน */
export function CommentForm({ t, orderId, logId, mediaId, hideContacts, compact }: { t: Dict; orderId: string; logId?: string; mediaId?: string; hideContacts: boolean; compact?: boolean }) {
  const { busy, err, run } = useAct(t);
  const [body, setBody] = useState("");
  const [masked, setMasked] = useState(false);
  return (
    <form className="mt-2 space-y-2" data-testid="svc-comment-form" onSubmit={(e) => { e.preventDefault(); void run(() => postCommentAction(orderId, body, { logId, mediaId }), (r) => { setMasked((r as { masked: boolean }).masked); setBody(""); }); }}>
      <textarea className={`field ${compact ? "min-h-12" : "min-h-16"}`} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} placeholder={logId ? t.s12_comment_on_log : t.s12_comment_ph} aria-label={t.s12_comment_ph} data-testid="svc-comment-body" />
      {hideContacts && <p className="text-xs text-muted">{t.s12_contacts_hidden}</p>}
      {masked && <p role="status" className="text-xs text-warning" data-testid="svc-masked-note">{t.s12_masked_note}</p>}
      <Btn type="submit" busy={busy} disabled={body.trim().length < 1} testId="svc-comment-send" variant="outline">{t.s12_send}</Btn>
      <Err msg={err} />
    </form>
  );
}
