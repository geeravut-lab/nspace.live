import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { fmt, type DictKey } from "@/lib/i18n/dict";
import { BackLink } from "./BackLink";

/** หน้าที่ยังไม่ถึงเฟส — แสดงสวย ๆ ว่าจะเปิดในเฟสไหน */
export async function ComingSoon({ title, phase, pathname }: { title: DictKey; phase: number; pathname: string }) {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname={pathname} t={t} />
      <section className="navy-hero mt-3 overflow-hidden rounded-3xl px-6 py-12 text-center md:px-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{t.comingSoonTitle}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold text-on-navy">{t[title]}</h1>
        <p className="mx-auto mt-4 max-w-md text-on-navy-muted">{fmt(t.comingSoonDesc, { phase })}</p>
        <Link href="/" className="btn gold-bg btn-gold mt-8">{t.comingSoonBack}</Link>
      </section>
    </div>
  );
}
