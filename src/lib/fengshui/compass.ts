// เข็มทิศ: ฟังก์ชันบริสุทธิ์ (ใช้ได้ทั้งฝั่งเครื่องผู้ใช้และเทสต์)

/** ค่าเฉลี่ยวงกลมขององศา (ลดการสั่นของเซนเซอร์); ไม่มีข้อมูล = null */
export function circMean(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = xs.reduce((a, d) => a + Math.sin((d * Math.PI) / 180), 0);
  const c = xs.reduce((a, d) => a + Math.cos((d * Math.PI) / 180), 0);
  return (((Math.atan2(s, c) * 180) / Math.PI) + 360) % 360;
}

/** ผลต่างมุมที่เล็กที่สุด 0–180 (เช่น 350° กับ 10° ต่างกัน 20°) */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

export type FacingVerdict = "match" | "close" | "off";
/** เทียบทิศที่วัดได้กับทิศที่ประกาศ: ≤15° ตรง · ≤45° ใกล้เคียง · มากกว่านั้น ไม่ตรง
 *  (เข็มทิศมือถือคลาดเคลื่อนหลายองศาได้เป็นปกติ จึงไม่ตัดสินที่ระดับภูเขา 15° เป๊ะ ๆ) */
export function facingVerdict(measured: number, listed: number): { verdict: FacingVerdict; diff: number } {
  const diff = angleDiff(measured, listed);
  return { verdict: diff <= 15 ? "match" : diff <= 45 ? "close" : "off", diff: Math.round(diff) };
}
