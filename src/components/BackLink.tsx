import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { parentOf } from "@/config/nav";
import type { Dict } from "@/lib/i18n/dict";

/** ลิงก์ "กลับไป <หน้าแม่>" บนสุดของทุกหน้าที่ไม่ใช่เมนูหลัก (BACK-BUTTON-KNOWLEDGE) */
export function BackLink({ pathname, t }: { pathname: string; t: Dict }) {
  const p = parentOf(pathname);
  if (!p) return null;
  return (
    <Link href={p.href} className="inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-sm font-medium text-muted hover:text-primary" data-testid="back-link">
      <ChevronLeft aria-hidden className="size-4" />
      {t.backTo} {t[p.label]}
    </Link>
  );
}
