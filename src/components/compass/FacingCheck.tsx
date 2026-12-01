"use client";

import { Compass } from "lucide-react";
import { fmt, type Dict } from "@/lib/i18n/dict";

import { MOUNTAIN_NAMES, mountainIndex, sectorOf } from "@/lib/fengshui/data";
import { facingVerdict } from "@/lib/fengshui/compass";
import { CompassView } from "./CompassView";
import { useCompass } from "./useCompass";

/** ผู้ซื้อยืนที่ทรัพย์จริงแล้ววัดทิศหน้าบ้าน เทียบกับที่ประกาศ (ตัวช่วยตรวจเบื้องต้น — ค่าอยู่บนเครื่อง ไม่ส่งไปที่ใด) */
export function FacingCheck({ t, listedDeg, listedLabel }: { t: Dict; listedDeg: number; listedLabel: string }) {
  const c = useCompass();
  const res = c.deg != null ? facingVerdict(c.deg, listedDeg) : null;
  const tone = res?.verdict === "match" ? "text-success" : res?.verdict === "close" ? "text-warning" : "text-danger";
  return (
    <section aria-labelledby="fc-h" data-testid="facing-check">
      <h2 id="fc-h" className="gold-rule font-display text-2xl font-semibold">{t.fc_title}</h2>
      <div className="card mt-5 p-5">
        <p className="text-xs text-muted">{t.fs_compass_how}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-[22rem_1fr] md:items-start">
          <CompassView t={t} c={c} listed={listedDeg} />
          <div className="min-w-0 space-y-2 text-sm">
            <p>{t.fc_listed}: <b data-testid="fc-listed">{Math.round(listedDeg)}° {listedLabel}</b></p>
            {c.on && c.deg != null && (
              <p aria-live="polite" data-testid="fc-reading">{t.fc_measured}: <b className="tabular-nums">{c.deg}° {sectorOf(c.deg)} · {MOUNTAIN_NAMES[mountainIndex(c.deg)]}</b></p>
            )}
            {c.on && res && (
              <p className={`text-base font-semibold ${tone}`} data-testid="fc-verdict" data-verdict={res.verdict} aria-live="polite">
                {t[`fc_v_${res.verdict}` as const]} <span className="font-normal text-muted">({fmt(t.fc_diff, { n: res.diff })})</span>
              </p>
            )}
            {c.problem && <p role="note" className="text-xs text-danger" data-testid="fc-problem">{c.problem === "denied" ? t.fs_compass_denied : t.fs_compass_unsupported}</p>}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {!c.on ? (
            <button type="button" className="btn btn-primary min-h-11" onClick={() => void c.start()} data-track-tool="compass_listing" data-testid="fc-start"><Compass aria-hidden className="size-4" />{t.fs_compass_start}</button>
          ) : (
            <button type="button" className="btn btn-outline min-h-11" onClick={c.stop} data-testid="fc-stop">{t.fs_compass_stop}</button>
          )}
        </div>
        <p className="mt-4 text-xs text-muted">{t.fc_note}</p>
      </div>
    </section>
  );
}
