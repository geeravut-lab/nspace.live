/** เปลี่ยนเส้นทางหลังล็อกอินได้เฉพาะ path ภายในเว็บเรา (กัน open redirect) */
export function safeNext(raw: string | null | undefined): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || /[\r\n]/.test(raw)) return "/";
  return raw;
}

/** เบราว์เซอร์ในแอป (LINE/Facebook/Instagram ฯลฯ) — Google ปฏิเสธการล็อกอินจาก WebView เหล่านี้ */
export function inAppBrowser(ua: string): "line" | "other" | null {
  if (/\bLine\//i.test(ua)) return "line";
  if (/FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Twitter|TikTok|musical_ly|Snapchat|KAKAOTALK|NAVER\(inapp/i.test(ua)) return "other";
  return null;
}

/** รหัสสาเหตุที่ปลอดภัยพอจะแสดงให้ผู้ใช้/แอดมินช่วยไล่ปัญหา */
export function oauthReason(e: { code?: string; name?: string; message?: string } | null | undefined): string {
  const raw = (e?.code || e?.name || e?.message || "unknown").toLowerCase();
  if (/verifier|flow_state|pkce/.test(raw) || /code verifier/.test((e?.message ?? "").toLowerCase())) return "no_verifier";
  if (/expired|invalid_grant|otp/.test(raw)) return "expired";
  return raw.replace(/[^a-z0-9_]+/g, "_").slice(0, 40);
}
