// ตรวจข้อความแชตที่เสี่ยงมิจฉาชีพ (ติดธง "flagged" ให้เจ้าหน้าที่ตรวจ ไม่บล็อกการสนทนา) — ฟังก์ชันบริสุทธิ์
const PATTERNS: RegExp[] = [
  /โอน(เงิน)?(มัดจำ|จอง|ล่วงหน้า)?.{0,12}(ก่อน|ด่วน|ทันที)/i,
  /(มัดจำ|จอง).{0,16}(ก่อนดู|ก่อนนัด|ผ่านบัญชีส่วนตัว|โอนเข้าบัญชี)/i,
  /(wire|western union|bitcoin|crypto|usdt|gift ?card)/i,
  /(send|transfer).{0,20}(deposit|money|payment).{0,20}(first|now|before)/i,
  /(เลขบัญชี|account no|promptpay).{0,20}\d{6,}/i,
  /(ติดต่อ|แอด|add).{0,12}(line|ไลน์|whatsapp|telegram|เทเลแกรม)/i,
  /https?:\/\/(?!nspace\.live)\S+/i,
  /(otp|รหัส ?ยืนยัน|รหัสผ่าน|password)/i,
];
export function scamFlag(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}
