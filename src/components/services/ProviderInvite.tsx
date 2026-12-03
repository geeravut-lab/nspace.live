import Link from "next/link";
import { ArrowRight, BadgeCheck, FileCheck2, Wallet } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";

const STEPS = [
  { n: 1, Icon: BadgeCheck, k: "h_prov_s1", d: "h_prov_s1d" },
  { n: 2, Icon: FileCheck2, k: "h_prov_s2", d: "h_prov_s2d" },
  { n: 3, Icon: Wallet, k: "h_prov_s3", d: "h_prov_s3d" },
] as const;

/** คำเชิญ + ขั้นตอนสมัครเป็นผู้ให้บริการ (ใช้ที่หน้าแรกและหน้าบริการทั้งหมด) — ลิงก์ไป /provider/apply (ไม่ล็อกอินจะถูกพาไปล็อกอินก่อน) */
export function ProviderInvite({ t, where }: { t: Dict; where: "home" | "services" }) {
  const tt = t as Record<string, string>;
  return (
    <section className="card mt-8 p-5 md:p-6" data-testid="provider-invite" data-where={where} aria-labelledby={`prov-inv-${where}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id={`prov-inv-${where}`} className="font-display text-2xl font-semibold">{tt.h_prov_title}</h2>
          <p className="mt-2 text-sm text-muted">{tt.h_prov_desc}</p>
        </div>
        <Link href="/provider/apply" className="btn btn-primary min-h-11 px-6" data-testid="provider-invite-cta">
          {tt.h_prov_cta} <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {STEPS.map(({ n, Icon, k, d }) => (
          <li key={n} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3" data-testid="provider-invite-step">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Icon aria-hidden className="size-5" strokeWidth={1.7} /></span>
            <span className="text-sm"><b className="block">{n}. {tt[k]}</b><span className="text-muted">{tt[d]}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
