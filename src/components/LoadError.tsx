import Link from "next/link";
import type { Dict } from "@/lib/i18n/dict";

/** อ่านข้อมูลไม่สำเร็จ ≠ ไม่มีรายการ — บอกผู้ใช้ตรง ๆ พร้อมปุ่มลองใหม่ (ไม่แสดงรายการว่างทั้งที่ข้อมูลอาจมีอยู่) */
export function LoadError({ t, href }: { t: Dict; href: string }) {
  return (
    <div role="alert" className="card p-8 text-center" data-testid="load-error">
      <p className="text-danger">{t.load_error}</p>
      <Link href={href} prefetch={false} className="btn btn-primary mt-4 min-h-11">{t.retry}</Link>
    </div>
  );
}
