import { requireAdminPage } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** ทุกหน้าใต้ /admin: คนที่ไม่ใช่แอดมินได้ 404 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">{children}</div>;
}
