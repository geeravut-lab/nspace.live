/** หน้าปัดเข็มทิศ: เหนืออยู่ด้านบน · เข็มเขียว = ทิศที่วัดได้ · จุดทอง = ทิศที่ประกาศ */
export function Dial({ measured, listed, label }: { measured: number | null; listed?: number | null; label: string }) {
  const pt = (deg: number, r: number) => [60 + r * Math.sin((deg * Math.PI) / 180), 60 - r * Math.cos((deg * Math.PI) / 180)] as const;
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={label} className="size-32 shrink-0" data-testid="compass-dial">
      <circle cx="60" cy="60" r="54" fill="none" stroke="var(--c-line)" strokeWidth="2" />
      {[["N", 0], ["E", 90], ["S", 180], ["W", 270]].map(([n, d]) => { const [x, y] = pt(d as number, 44); return <text key={n as string} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="600" fill="var(--c-muted)">{n}</text>; })}
      {listed != null && (() => { const [x, y] = pt(listed, 54); return <circle cx={x} cy={y} r="6" fill="var(--c-gold, #c9a24a)" stroke="var(--c-surface)" strokeWidth="2" data-testid="dial-listed" />; })()}
      {measured != null && (() => { const [x, y] = pt(measured, 36); return <line x1="60" y1="60" x2={x} y2={y} stroke="var(--c-primary)" strokeWidth="4" strokeLinecap="round" data-testid="dial-needle" />; })()}
      <circle cx="60" cy="60" r="4" fill="var(--c-primary)" />
    </svg>
  );
}
