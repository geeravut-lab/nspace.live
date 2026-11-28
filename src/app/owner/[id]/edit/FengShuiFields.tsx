"use client";

import { useEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import type { Lang } from "@/lib/i18n/dict";
import { FLAGS, LAND_SHAPES, MOUNTAIN_NAMES, mountainIndex, sectorOf, type FlagGroup } from "@/lib/fengshui/data";

export type FsValue = { facing_deg: string; facing_source: string; land_shape: string; fs_flags: string[]; fs_flags_remedied: string[] };
type Props = { t: Dict; lang: Lang; value: FsValue; showShape: boolean; onChange: (patch: Partial<FsValue>) => void };

const GROUPS: FlagGroup[] = ["land", "road", "water", "back", "nb", "door", "int"];
type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number };
type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

const circMean = (xs: number[]) => {
  const s = xs.reduce((a, d) => a + Math.sin((d * Math.PI) / 180), 0);
  const c = xs.reduce((a, d) => a + Math.cos((d * Math.PI) / 180), 0);
  return (((Math.atan2(s, c) * 180) / Math.PI) + 360) % 360;
};

/** เข็มทิศมือถือ: ค่าเฉลี่ยวงกลมของ 12 ตัวอย่างล่าสุด (ลดสั่น) — ไม่ส่งค่าไปไหนจนกว่าผู้ใช้กด "ใช้ค่านี้" */
function CompassCapture({ t, onUse }: { t: Dict; onUse: (deg: number) => void }) {
  const [on, setOn] = useState(false);
  const [deg, setDeg] = useState<number | null>(null);
  const [problem, setProblem] = useState<"denied" | "unsupported" | null>(null);
  const buf = useRef<number[]>([]);
  const denied = useRef(false);

  useEffect(() => {
    if (!on) return;
    const handler = (e: Event) => {
      const ev = e as OrientationEvt;
      let h: number | null = null;
      if (typeof ev.webkitCompassHeading === "number") h = ev.webkitCompassHeading;
      else if (ev.absolute && typeof ev.alpha === "number") h = (360 - ev.alpha) % 360;
      if (h == null || Number.isNaN(h)) return;
      buf.current = [...buf.current.slice(-11), h];
      setDeg(Math.round(circMean(buf.current)));
    };
    window.addEventListener("deviceorientationabsolute", handler, true);
    window.addEventListener("deviceorientation", handler, true);
    const timeout = window.setTimeout(() => {
      if (buf.current.length === 0) { setProblem(denied.current ? "denied" : "unsupported"); setOn(false); }
    }, 2500);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handler, true);
      window.removeEventListener("deviceorientation", handler, true);
      window.clearTimeout(timeout);
    };
  }, [on]);

  async function start() {
    setProblem(null);
    buf.current = [];
    setDeg(null);
    const D = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as IOSOrientation | null;
    if (!D) { setProblem("unsupported"); return; }
    denied.current = false;
    if (typeof D.requestPermission === "function") {
      // iOS ต้องขอสิทธิ์; บางเบราว์เซอร์มีฟังก์ชันนี้แต่ยังส่ง event ได้ จึงลองฟังต่อ ถ้าไม่มี event ภายใน 2.5 วินาทีค่อยแจ้งว่าไม่ได้รับอนุญาต
      try { denied.current = (await D.requestPermission()) !== "granted"; } catch { denied.current = true; }
    }
    setOn(true);
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4" data-testid="fs-compass">
      <p className="flex items-center gap-2 text-sm font-semibold"><Compass aria-hidden className="size-4 text-gold-ink" />{t.fs_compass_title}</p>
      <p className="mt-1 text-xs text-muted">{t.fs_compass_how}</p>
      {on && deg != null && (
        <p className="mt-3 text-2xl font-semibold tabular-nums" data-testid="fs-compass-reading" aria-live="polite">
          {deg}° <span className="text-base font-normal text-muted">{sectorOf(deg)} · {MOUNTAIN_NAMES[mountainIndex(deg)]}</span>
        </p>
      )}
      {problem && <p role="note" className="mt-2 text-xs text-danger" data-testid="fs-compass-problem">{problem === "denied" ? t.fs_compass_denied : t.fs_compass_unsupported}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!on ? (
          <button type="button" className="btn btn-outline min-h-11" onClick={() => void start()} data-testid="fs-compass-start">{t.fs_compass_start}</button>
        ) : (
          <>
            <button type="button" className="btn btn-primary min-h-11" disabled={deg == null} onClick={() => { if (deg != null) { onUse(deg); setOn(false); } }} data-testid="fs-compass-use">{t.fs_compass_use}</button>
            <button type="button" className="btn btn-outline min-h-11" onClick={() => setOn(false)}>{t.fs_compass_stop}</button>
          </>
        )}
      </div>
    </div>
  );
}

export function FengShuiFields({ t, lang, value, showShape, onChange }: Props) {
  const deg = value.facing_deg.trim() === "" ? null : Number(value.facing_deg);
  const valid = deg != null && Number.isFinite(deg) && deg >= 0 && deg < 360;
  const sit = valid ? (deg + 180) % 360 : null;
  let nearBoundary = false;
  if (sit != null) {
    const within = (((sit - 337.5) % 15) + 15) % 15;
    nearBoundary = Math.min(within, 15 - within) <= 3;
  }
  const flagSet = new Set(value.fs_flags);
  const remSet = new Set(value.fs_flags_remedied);
  const toggle = (id: string) => {
    const next = new Set(flagSet);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange({ fs_flags: [...next], fs_flags_remedied: value.fs_flags_remedied.filter((x) => next.has(x)) });
  };
  const toggleRem = (id: string) => {
    const next = new Set(remSet);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange({ fs_flags_remedied: [...next] });
  };
  const SRC = ["door", "balcony", "road", "user", "compass"] as const;

  return (
    <section className="space-y-5 rounded-2xl border border-line p-4" data-testid="fs-section">
      <div>
        <h3 className="font-serif text-lg font-semibold">{t.fs_title}</h3>
        <p className="mt-1 text-xs text-muted">{t.fs_hint}</p>
      </div>

      <CompassCapture t={t} onUse={(d) => onChange({ facing_deg: String(d % 360), facing_source: "compass" })} />

      {valid && sit != null && (
        <p className="text-sm" data-testid="fs-facing-info">
          {t.fs_facing_now}: <b>{Math.round(deg!)}° {sectorOf(deg!)}</b> · {t.fs_sitting_now}: <b>{Math.round(sit)}° {sectorOf(sit)} {MOUNTAIN_NAMES[mountainIndex(sit)]}</b>
          {nearBoundary && <span role="note" className="mt-1 block text-xs text-warning" data-testid="fs-near-boundary">{t.fs_near_boundary}</span>}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">{t.fs_facing_source}
          <select className="field mt-1" value={value.facing_source} onChange={(e) => onChange({ facing_source: e.target.value })} data-testid="fs-facing-source">
            <option value="">{t.wiz_none}</option>
            {SRC.map((s) => <option key={s} value={s}>{t[`fs_src_${s}` as const]}</option>)}
          </select>
        </label>
        {showShape && (
          <label className="block text-sm font-medium">{t.fs_land_shape}
            <select className="field mt-1" value={value.land_shape} onChange={(e) => onChange({ land_shape: e.target.value })} data-testid="fs-land-shape">
              <option value="">{t.wiz_none}</option>
              {LAND_SHAPES.map((s) => <option key={s} value={s}>{t[`shape_${s}` as const]}</option>)}
            </select>
          </label>
        )}
      </div>

      <div>
        <p className="text-sm font-medium">{t.fs_flags_title} <span className="ml-1 text-xs font-normal text-muted" data-testid="fs-flag-count">{t.fs_flags_count} {value.fs_flags.length}</span></p>
        <div className="mt-2 space-y-2">
          {GROUPS.map((g) => (
            <details key={g} className="rounded-xl border border-line" data-testid={`fs-group-${g}`}>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between px-3 text-sm font-medium">
                {t[`fs_group_${g}` as const]}
                <span className="text-xs text-muted">{FLAGS.filter((f) => f.group === g && flagSet.has(f.id)).length}/{FLAGS.filter((f) => f.group === g).length}</span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {FLAGS.filter((f) => f.group === g).map((f) => (
                  <li key={f.id} className="px-3 py-1">
                    <label className="flex min-h-11 items-start gap-3 py-2 text-sm">
                      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" checked={flagSet.has(f.id)} onChange={() => toggle(f.id)} data-testid={`fs-flag-${f.id}`} />
                      <span className="flex-1">{lang === "en" ? f.en : f.th}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${f.sign > 0 ? "bg-primary-soft text-primary" : "bg-warning/15 text-warning"}`}>{f.sign > 0 ? t.fs_good : t.fs_bad}</span>
                    </label>
                    {f.sign < 0 && f.fix && flagSet.has(f.id) && (
                      <label className="mb-2 ml-8 flex min-h-9 items-center gap-2 text-xs text-muted">
                        <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={remSet.has(f.id)} onChange={() => toggleRem(f.id)} data-testid={`fs-rem-${f.id}`} />
                        {t.fs_flag_remedied}
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted">{t.fs_disclaimer}</p>
    </section>
  );
}
