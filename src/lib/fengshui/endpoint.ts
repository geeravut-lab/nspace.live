/** ตรวจ endpoint ของผู้ให้บริการภายนอก: https เท่านั้น ห้าม IP/localhost/ชื่อภายใน (กัน SSRF) — ฟังก์ชันบริสุทธิ์ */
export function endpointProblem(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return "err_endpoint_invalid"; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return "err_endpoint_invalid";
  const h = u.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(h) || !h.includes(".")) return "err_endpoint_invalid";
  if (/^[0-9.]+$/.test(h)) return "err_endpoint_invalid"; // IPv4
  if (/(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(h)) return "err_endpoint_invalid";
  if (raw.length > 300) return "err_endpoint_invalid";
  return null;
}
