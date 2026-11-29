"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { aiFloorplanAction, aiTranslateAction, aiWriteDescriptionAction, decideSuggestionAction, mapSuggestionsAction } from "@/app/actions/ai";
import { FLAG_BY_ID } from "@/lib/fengshui/data";

/** ปุ่ม AI ในขั้นข้อความ: เขียนคำบรรยาย / แปล — ผลเข้าช่องให้เจ้าของแก้ก่อนบันทึก (ไม่บันทึกเอง) */
export function AiTextTools({ t, listingId, th, en, onFill }: { t: Dict; listingId: string; th: string; en: string; onFill: (k: "description_th" | "description_en" | "description_zh", v: string) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string; text?: string }>, key: "description_th" | "description_en" | "description_zh") => start(async () => { const r = await fn(); if (!r.ok) return setError(errorText(r.code, t)); setError(null); onFill(key, r.text ?? ""); });
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-3" data-testid="ai-text-tools">
      <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending} data-testid="ai-write-th" onClick={() => run(() => aiWriteDescriptionAction(listingId, "th"), "description_th")}><Sparkles aria-hidden className="size-4" />{t.aw_write_th}</button>
      <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending} data-testid="ai-write-en" onClick={() => run(() => aiWriteDescriptionAction(listingId, "en"), "description_en")}><Sparkles aria-hidden className="size-4" />{t.aw_write_en}</button>
      <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending || !th.trim()} data-testid="ai-th-en" onClick={() => run(() => aiTranslateAction(th, "en"), "description_en")}>{t.aw_th_en}</button>
      <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending || !en.trim()} data-testid="ai-en-th" onClick={() => run(() => aiTranslateAction(en, "th"), "description_th")}>{t.aw_en_th}</button>
      <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending || !(en.trim() || th.trim())} data-testid="ai-to-zh" onClick={() => run(() => aiTranslateAction(en.trim() || th, "zh"), "description_zh")}>{t.aw_to_zh}</button>
      {pending && <span className="ns-spinner size-4 text-primary" aria-hidden />}
      {error && <p role="note" className="w-full text-xs text-danger" data-testid="ai-tools-error">{error}</p>}
      <p className="w-full text-xs text-muted">{t.aw_note}</p>
    </div>
  );
}

export type Suggestion = { id: string; flag: string; source: "floorplan" | "map"; evidence: string };
/** ข้อเสนอแนะ flag ฮวงจุ้ยจากผังห้อง/แผนที่ — "รอยืนยัน" จริงจนกว่าเจ้าของกดยอมรับ */
export function FsSuggestions({ t, lang, listingId, suggestions, hasFloorplan }: { t: Dict; lang: "th" | "en"; listingId: string; suggestions: Suggestion[]; hasFloorplan: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const go = (fn: () => Promise<{ ok: boolean; code?: string }>, ok?: string) => start(async () => { const r = await fn(); if (!r.ok) { setNote(null); return setError(errorText(r.code, t)); } setError(null); setNote(ok ?? null); router.refresh(); });
  return (
    <section className="space-y-3 rounded-2xl border border-line p-4" data-testid="fs-suggestions">
      <h3 className="font-serif text-lg font-semibold">{t.fsg_title}</h3>
      <p className="text-xs text-muted">{t.fsg_desc}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending || !hasFloorplan} data-testid="ai-floorplan" onClick={() => go(() => aiFloorplanAction(listingId), t.fsg_done)}><Sparkles aria-hidden className="size-4" />{t.fsg_floorplan}</button>
        <button type="button" className="btn btn-outline min-h-10 text-xs" disabled={pending} data-testid="map-suggest" onClick={() => go(() => mapSuggestionsAction(listingId), t.fsg_done)}>{t.fsg_map}</button>
        {pending && <span className="ns-spinner size-4 text-primary" aria-hidden />}
      </div>
      {!hasFloorplan && <p className="text-xs text-muted">{t.fsg_need_floorplan}</p>}
      {error && <p role="note" className="text-xs text-danger" data-testid="fsg-error">{error}</p>}
      {note && <p role="note" className="text-xs text-success" data-testid="fsg-note">{note}</p>}
      {suggestions.length > 0 && (
        <ul className="space-y-2" data-testid="fsg-list">
          {suggestions.map((s) => {
            const f = FLAG_BY_ID.get(s.flag);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 p-2 text-sm" data-testid="fsg-item" data-flag={s.flag}>
                <span className="min-w-0"><b>{f ? (lang === "en" ? f.en : f.th) : s.flag}</b> <span className="text-xs text-muted">· {s.source === "floorplan" ? t.fsg_src_floorplan : t.fsg_src_map} · {s.evidence}</span> <span className="ml-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] text-warning">{t.fsg_pending}</span></span>
                <span className="flex gap-2">
                  <button type="button" className="btn btn-primary min-h-9 px-3 text-xs" disabled={pending} data-testid="fsg-accept" onClick={() => go(() => decideSuggestionAction(s.id, true))}>{t.fsg_accept}</button>
                  <button type="button" className="btn btn-outline min-h-9 px-3 text-xs" disabled={pending} data-testid="fsg-reject" onClick={() => go(() => decideSuggestionAction(s.id, false))}>{t.fsg_reject}</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
