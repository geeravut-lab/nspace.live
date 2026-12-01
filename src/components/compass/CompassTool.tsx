"use client";

import { Compass } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { MOUNTAIN_NAMES, mountainIndex, sectorOf } from "@/lib/fengshui/data";
import { CompassView } from "./CompassView";
import { useCompass } from "./useCompass";

/** เข็มทิศวัดทิศอิสระ (หน้า "ฮวงจุ้ย") — ผู้ซื้อวัดทิศที่ทรัพย์/ห้องใดก็ได้ ค่าอยู่บนเครื่องเท่านั้น */
export function CompassTool({ t }: { t: Dict }) {
  const c = useCompass();
  return (
    <section className="card mb-6 p-5" data-testid="compass-tool">
      <p className="flex items-center gap-2 text-sm font-semibold"><Compass aria-hidden className="size-4 text-gold-ink" />{t.fc_tool_title}</p>
      <p className="mt-1 text-xs text-muted">{t.fc_tool_desc}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-[22rem_1fr] md:items-start">
        <CompassView t={t} c={c} />
        <div className="min-w-0 space-y-3 text-sm">
          {c.on && c.deg != null ? (
            <p className="text-2xl font-semibold tabular-nums" aria-live="polite" data-testid="ct-reading">{c.deg}° <span className="text-base font-normal text-muted">{sectorOf(c.deg)} · {MOUNTAIN_NAMES[mountainIndex(c.deg)]}</span></p>
          ) : (
            <p className="text-muted">{t.fs_compass_how}</p>
          )}
          {c.problem && <p role="note" className="text-xs text-danger" data-testid="ct-problem">{c.problem === "denied" ? t.fs_compass_denied : t.fs_compass_unsupported}</p>}
          {!c.on ? (
            <button type="button" className="btn btn-primary min-h-11" onClick={() => void c.start()} data-track-tool="compass_tool" data-testid="ct-start">{t.fs_compass_start}</button>
          ) : (
            <button type="button" className="btn btn-outline min-h-11" onClick={c.stop} data-testid="ct-stop">{t.fs_compass_stop}</button>
          )}
        </div>
      </div>
    </section>
  );
}
