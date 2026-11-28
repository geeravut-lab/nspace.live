/** ใบแจ้งหนี้รายเดือน: ค่าพื้นฐาน + ส่วนที่เกินโควตาที่รวมไว้ × ราคาต่อครั้ง (ปัดเป็นสตางค์) */
export function invoiceAmount(o: { calls: number; included: number; baseFee: number; overagePrice: number }): { overageCalls: number; amount: number } {
  const overageCalls = Math.max(0, Math.floor(o.calls) - Math.max(0, Math.floor(o.included)));
  const amount = Math.round((o.baseFee + overageCalls * o.overagePrice) * 100) / 100;
  return { overageCalls, amount };
}

/** ตัวจำกัดอัตราแบบหน้าต่างคงที่ในหน่วยความจำ (ต่อ instance) — ใช้คู่กับโควตารายเดือนในฐานข้อมูล */
export function createLimiter(windowMs = 60_000) {
  const m = new Map<string, { start: number; n: number }>();
  return {
    hit(key: string, max: number, now = Date.now()): { ok: boolean; remaining: number; resetMs: number } {
      if (m.size > 5000) for (const [k, v] of m) if (now - v.start >= windowMs) m.delete(k);
      const cur = m.get(key);
      if (!cur || now - cur.start >= windowMs) { m.set(key, { start: now, n: 1 }); return { ok: true, remaining: max - 1, resetMs: windowMs }; }
      cur.n++;
      return { ok: cur.n <= max, remaining: Math.max(0, max - cur.n), resetMs: windowMs - (now - cur.start) };
    },
  };
}

/** เดือนก่อนหน้า (วันที่ 1) ตามเวลาไทย */
export function previousMonth(now = Date.now()): string {
  const d = new Date(now + 7 * 3600_000);
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
}
export const monthStart = (period: string) => period.slice(0, 7) + "-01";
