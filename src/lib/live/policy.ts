// นโยบายของ Live sync (pure): ฟัง topic ไหน, หน้าไหนห้าม refresh เอง, จังหวะ fallback — เทสได้โดยไม่ต้องมี browser

/** ทุกหน้าฟังเฉพาะของตัวเอง `u:<uid>`; หน้าแอดมินเพิ่ม `admin` (ฝั่งฐานข้อมูลตรวจสิทธิ์อีกชั้น) */
export function liveTopicsFor(pathname: string, who: { userId: string; isAdmin: boolean }): string[] {
  const t = [`u:${who.userId}`];
  if (who.isAdmin && pathname.startsWith("/admin")) t.push("admin");
  return t;
}

/** หน้าที่ผู้ใช้มีงานค้างในมือ — ไม่ refresh เองจน "กำลังพิมพ์" หมด (ฟอร์มยาว/อัปโหลด) */
export const NO_REFRESH_PREFIXES = ["/owner/new", "/verify"];
export const canRefreshOn = (pathname: string) => !NO_REFRESH_PREFIXES.some((p) => pathname.startsWith(p)) && !/^\/owner\/[^/]+\/edit/.test(pathname);

/** ช้าลงเรื่อย ๆ เมื่อเงียบ: ×1 → ×2 หลัง 6 ครั้งไม่เปลี่ยน → ×4 หลัง 18 ครั้ง; สูงสุด 60 วินาที; แท็บซ่อน = 30 วินาที */
export function nextDelay(baseMs: number, quiet: number, hidden: boolean): number {
  if (hidden) return 30_000;
  const mult = quiet >= 18 ? 4 : quiet >= 6 ? 2 : 1;
  return Math.min(60_000, baseMs * mult);
}
