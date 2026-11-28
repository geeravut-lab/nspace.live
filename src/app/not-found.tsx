import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-lg place-items-center px-4 text-center">
      <div>
        <p className="gold-text font-display text-8xl font-bold">404</p>
        <Link href="/" className="btn btn-primary mt-6">{t.comingSoonBack}</Link>
      </div>
    </div>
  );
}
