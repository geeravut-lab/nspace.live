"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { SECTOR_COLOR, mountainTag } from "@/lib/fengshui/luopan";
import { Luopan } from "./Luopan";

type State = { on: boolean; deg: number | null; turn: number; stable: boolean };

/** หน้าปัดเข็มทิศ + ป้ายทิศ/องศา + ตัวบอกว่า "ค่านิ่งแล้ว" + คำแนะนำ — ใช้ร่วมกันทุกที่ที่มีเข็มทิศ */
export function CompassView({ t, c, listed, goldLabel }: { t: Dict; c: State; listed?: number | null; goldLabel?: string }) {
  const tag = c.deg != null ? mountainTag(c.deg) : null;
  return (
    <div className="rounded-3xl bg-[#0b1c2b] p-4 text-white" data-testid="compass-view">
      <Luopan t={t} heading={c.on ? c.deg : null} turn={c.turn} listed={listed} active={c.on} />
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2" aria-live="polite">
        <span className="rounded-full px-4 py-2 text-xl font-bold" style={{ background: tag ? SECTOR_COLOR[tag.sector] : "#3b566b", color: "#0b1c2b" }} data-testid="cp-code">{c.on && tag ? tag.code : "—"}</span>
        <span className="rounded-full bg-[#1b4259] px-4 py-2 text-xl font-bold tabular-nums" data-testid="cp-deg">{c.on && c.deg != null ? `${c.deg}°` : "—"}</span>
        {c.on && tag && <span className="rounded-full bg-[#1b4259] px-3 py-2 text-lg" lang="zh" data-testid="cp-name">{tag.name}</span>}
      </div>
      {c.on && (
        <p className={`mt-3 flex items-center justify-center gap-1.5 text-sm font-medium ${c.stable ? "text-emerald-300" : "text-amber-200"}`} data-testid="cp-stable" data-stable={c.stable ? "1" : "0"}>
          {c.stable ? <CheckCircle2 aria-hidden className="size-4" /> : <Loader2 aria-hidden className="size-4 animate-spin" />}
          {c.stable ? t.cp_stable : t.cp_unstable}
        </p>
      )}
      <ul className="mt-3 space-y-1 text-xs text-white/75">
        <li><span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full bg-red-500 align-middle" />{t.cp_legend_arrow}</li>
        {listed != null && <li><span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full bg-[#e2b84a] align-middle" />{goldLabel ?? t.cp_legend_gold}</li>}
        <li>{t.cp_calibrate}</li>
      </ul>
    </div>
  );
}
