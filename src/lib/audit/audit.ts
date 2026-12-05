// ฟังก์ชันบริสุทธิ์ของ audit — ดู docs/AUDIT-TRAIL-KNOWLEDGE.md

export const AUDIT_ACTION_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

export function isAuditAction(v: unknown): v is string {
  return typeof v === "string" && v.length >= 3 && v.length <= 120 && AUDIT_ACTION_RE.test(v);
}

/** กลุ่มของ event = คำแรกของ action (ใช้กับสวิตช์เปิด/ปิดรายกลุ่ม) */
export const AUDIT_KINDS = ["auth", "admin", "settings", "brand", "listing", "offer", "viewing", "verify", "fengshui", "ai", "line", "db", "user", "payment", "boost", "plan", "contract", "rent", "expert", "service", "deal", "analytics", "partner", "security", "audit"] as const;

const FORBIDDEN_KEY = /name|address|addr|phone|tel|mobile|email|mail|password|passwd|pass|token|secret|key|note|message|text|comment|birth|id_card|citizen|line_id/i;

/** ทิ้ง key ที่สื่อถึงข้อมูลส่วนบุคคล/secret; จำกัดขนาด — detail มีแต่ id รหัส สถานะ ตัวเลข */
export function cleanDetail(detail: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!detail) return out;
  let n = 0;
  for (const [k, v] of Object.entries(detail)) {
    if (n >= 20) break;
    if (FORBIDDEN_KEY.test(k) && !/^(by|to|from)$/.test(k)) continue;
    if (v === null || typeof v === "number" || typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 120);
    else if (Array.isArray(v)) out[k] = v.slice(0, 20).map((x) => (typeof x === "string" ? x.slice(0, 120) : typeof x === "number" || typeof x === "boolean" ? x : null));
    else continue;
    n++;
  }
  return out;
}
