"use client";

import type { Dict } from "@/lib/i18n/dict";
import { MOUNTAIN_NAMES, SECTORS } from "@/lib/fengshui/data";
import { SECTOR_COLOR, mountainCenter } from "@/lib/fengshui/luopan";

const C = 200;
/** 八卦 ประจำทิศ (坎 N · 艮 NE · 震 E · 巽 SE · 離 S · 坤 SW · 兌 W · 乾 NW) */
const TRIGRAM = ["坎", "艮", "震", "巽", "離", "坤", "兌", "乾"];
const pt = (deg: number, r: number) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)] as const;
/** ส่วนโค้งวงแหวนระหว่างองศา a→b (สัมพัทธ์เหนือ) รัศมี r1(ใน)–r2(นอก) */
function wedge(a: number, b: number, r1: number, r2: number) {
  const [x1, y1] = pt(a, r2), [x2, y2] = pt(b, r2), [x3, y3] = pt(b, r1), [x4, y4] = pt(a, r1);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r2} ${r2} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L${x3.toFixed(2)} ${y3.toFixed(2)} A${r1} ${r1} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`;
}

/** หน้าปัดเข็มทิศ "ลั่วผัน": หมุนตามทิศที่หัน (เหนืออยู่ตามจริง) · ลูกศรแดงคงที่ด้านบน = ทิศที่คุณหันหน้า */
export function Luopan({ t, heading, turn, listed, active = true }: { t: Dict; heading: number | null; turn: number; listed?: number | null; active?: boolean }) {
  const rotate = active ? -turn : 0;
  const tickRing = [];
  for (let d = 0; d < 360; d += 5) {
    const major = d % 30 === 0, mid = d % 10 === 0;
    const [x1, y1] = pt(d, 176), [x2, y2] = pt(d, major ? 166 : mid ? 169 : 172);
    tickRing.push(<line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#9fb4c4" strokeWidth={major ? 1.6 : 0.8} />);
  }
  const degLabels = Array.from({ length: 12 }, (_, i) => i * 30).filter((d) => d % 90 !== 0).map((d) => {
    const [x, y] = pt(d, 186);
    return <text key={d} x={x} y={y} transform={`rotate(${d} ${x} ${y})`} textAnchor="middle" dominantBaseline="central" fontSize="10" fill="#9fb4c4">{d}</text>;
  });
  const dirRing = SECTORS.map((s, i) => {
    const deg = i * 45;
    const [x, y] = pt(deg, 156);
    return <text key={s} x={x} y={y} transform={`rotate(${deg} ${x} ${y})`} textAnchor="middle" dominantBaseline="central" fontSize="17" fontWeight="700" fill={SECTOR_COLOR[s]}>{s}</text>;
  });
  const mountains = MOUNTAIN_NAMES.map((name, i) => {
    const c = mountainCenter(i), sector = SECTORS[Math.floor(i / 3)];
    const [x, y] = pt(c, 129);
    return (
      <g key={name}>
        <path d={wedge(c - 7.5, c + 7.5, 112, 146)} fill={Math.floor(i / 3) % 2 ? "#1b4259" : "#143448"} stroke="#0b2233" strokeWidth="0.8" />
        <text x={x} y={y} transform={`rotate(${c} ${x} ${y})`} textAnchor="middle" dominantBaseline="central" fontSize="17" fill={SECTOR_COLOR[sector]}>{name}</text>
      </g>
    );
  });
  const inner = SECTORS.map((s, i) => {
    const deg = i * 45, [x, y] = pt(deg, 91);
    return (
      <g key={s}>
        <path d={wedge(deg - 22.5, deg + 22.5, 70, 110)} fill={SECTOR_COLOR[s]} fillOpacity="0.88" stroke="#0b2233" strokeWidth="1" />
        <text x={x} y={y} transform={`rotate(${deg} ${x} ${y})`} textAnchor="middle" dominantBaseline="central" fontSize="20" fontWeight="700" fill="#0b2233">{TRIGRAM[i]}</text>
      </g>
    );
  });
  const [lx, ly] = listed != null ? pt(listed, 192) : [0, 0];
  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={t.cp_dial_label} className={`mx-auto block aspect-square w-full max-w-[22rem] ${active ? "" : "opacity-70"}`} data-testid="compass-dial" data-heading={heading ?? ""}>
      <circle cx={C} cy={C} r="198" fill="#0f2233" />
      <g style={{ transform: `rotate(${rotate}deg)`, transformOrigin: `${C}px ${C}px`, transition: "transform 180ms linear" }} data-testid="luopan-disc">
        <circle cx={C} cy={C} r="194" fill="none" stroke="#3b566b" strokeWidth="1.5" />
        {tickRing}{degLabels}
        {dirRing}
        {mountains}
        {inner}
        <circle cx={C} cy={C} r="68" fill="#0b2233" stroke="#3b566b" />
        {listed != null && <circle cx={lx} cy={ly} r="7" fill="#e2b84a" stroke="#0f2233" strokeWidth="2" data-testid="dial-listed" />}
      </g>
      {/* ลูกศรแดงคงที่ = ทิศที่หันหน้า */}
      <line x1={C} y1={C} x2={C} y2="26" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" data-testid="luopan-arrow" />
      <polygon points={`${C},8 ${C - 9},28 ${C + 9},28`} fill="#ef4444" />
      <circle cx={C} cy={C} r="6" fill="#ef4444" />
    </svg>
  );
}
