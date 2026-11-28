// ตรวจรหัสผ่านในโค้ดก่อนถามเซิร์ฟเวอร์ (CHANGE-PASSWORD-KNOWLEDGE) — คืนรหัส err_* หรือ null
export const PASSWORD_MIN = 8;

export function passwordProblem(input: { current?: string; next: string; confirm: string; requireCurrent: boolean }): string | null {
  if (input.requireCurrent && !input.current) return "err_password_current_empty";
  if (input.next.length < PASSWORD_MIN) return "err_weak_password";
  if (input.next.length > 72) return "err_password_too_long";
  if (input.next !== input.confirm) return "err_password_mismatch";
  if (input.requireCurrent && input.next === input.current) return "err_password_same";
  return null;
}

export function isEmail(v: string): boolean {
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}
