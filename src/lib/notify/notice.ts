// รูปแบบแจ้งเตือนเดียวของทั้งระบบ — ฟังก์ชันบริสุทธิ์
export type Category = "transactional" | "reminder" | "marketing";
export type Notice = {
  kind: string;
  title: string;
  /** บรรทัด "ป้าย: ค่า" ต่อกันด้วย \n (ข้อความแรกอาจเป็นสรุปสั้น) */
  body: string;
  href: string | null;
  dedupeKey?: string;
  category: Category;
  urgent?: boolean;
  imageUrl?: string | null;
};

/** href ต้องเป็น path ภายในแอปเท่านั้น (ไม่ใช่ //host หรือ URL เต็ม) */
export function safeHref(h: string | null | undefined): string | null {
  if (!h || typeof h !== "string") return null;
  if (!/^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(h) || h.length > 200) return null;
  return h;
}

export const noticeBody = (summary: string, rows: [string, string][] = []) => [summary, ...rows.map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join("\n");

/** แยก body เป็น [สรุป, [[ป้าย, ค่า], …]] — นับเป็นป้ายเมื่อส่วนหน้า ": " ยาว ≤ 24 ตัว */
export function parseNoticeBody(body: string): { summary: string; rows: [string, string][] } {
  const rows: [string, string][] = [];
  const sum: string[] = [];
  for (const line of body.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const i = line.indexOf(": ");
    if (i > 0 && i <= 24) rows.push([line.slice(0, i), line.slice(i + 2)]);
    else sum.push(line);
  }
  return { summary: sum.join(" "), rows };
}

export const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, Math.max(0, n - 1)) + "…");
