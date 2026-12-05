import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";

/** โน้ตแจ้งผู้ที่ยังไม่ล็อกอินว่าฟีเจอร์ AI ต้องเข้าสู่ระบบก่อน (แสดงเฉพาะผู้เยี่ยมชม; การตรวจสิทธิ์จริงอยู่ที่ server action เสมอ) */
export function AiLoginNote({ t, next, tone }: { t: Dict; next: string; tone: "navy" | "light" }) {
  const tt = t as Record<string, string>;
  const cls = tone === "navy"
    ? "border-gold/40 bg-navy-deep/50 text-on-navy-muted"
    : "border-line bg-surface text-ink";
  return (
    <p role="note" className={`mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl border px-4 py-2.5 text-left text-xs md:text-sm ${cls}`} data-testid="ai-login-note">
      <LockKeyhole aria-hidden className={`size-4 shrink-0 ${tone === "navy" ? "text-gold" : "text-primary"}`} strokeWidth={1.8} />
      <span className="min-w-0 flex-1 basis-60">{tt.ai_login_note}</span>
      <Link href={`/login?next=${encodeURIComponent(next)}`} className={`font-semibold underline underline-offset-2 ${tone === "navy" ? "text-gold" : "text-primary"}`} data-testid="ai-login-cta">{tt.ai_login_cta}</Link>
    </p>
  );
}
