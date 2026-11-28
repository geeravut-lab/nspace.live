// PromptPay (EMVCo / Thai QR Payment) — สร้าง payload สำหรับ QR; ฟังก์ชันบริสุทธิ์

export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const tlv = (id: string, v: string) => `${id}${String(v.length).padStart(2, "0")}${v}`;

/** เบอร์มือถือ (0xxxxxxxxx) → 0066xxxxxxxxx; เลขบัตร/นิติบุคคล 13 หลัก ใช้ตรง ๆ; อย่างอื่น = ไม่รองรับ */
export function normalizeTarget(raw: string): { kind: "phone" | "taxid"; value: string } | null {
  const d = String(raw ?? "").replace(/[\s-]/g, "");
  if (/^0\d{9}$/.test(d)) return { kind: "phone", value: "0066" + d.slice(1) };
  if (/^\d{13}$/.test(d)) return { kind: "taxid", value: d };
  return null;
}

export function promptpayPayload(target: string, amountThb?: number): string | null {
  const t = normalizeTarget(target);
  if (!t) return null;
  const acct = tlv("00", "A000000677010111") + tlv(t.kind === "phone" ? "01" : "02", t.value);
  const hasAmount = typeof amountThb === "number" && Number.isFinite(amountThb) && amountThb > 0;
  const body =
    tlv("00", "01") + tlv("01", hasAmount ? "12" : "11") + tlv("29", acct) + tlv("58", "TH") + tlv("53", "764") +
    (hasAmount ? tlv("54", (Math.round(amountThb * 100) / 100).toFixed(2)) : "") + "6304";
  return body + crc16(body);
}
