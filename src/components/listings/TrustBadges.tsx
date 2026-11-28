import { BadgeCheck, CalendarCheck, FileCheck2, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import type { TrustBadges } from "@/lib/trust/badges";

/** ป้ายความน่าเชื่อถือ — แสดงเฉพาะสิ่งที่ผ่านการตรวจจริง; ไม่มีป้าย = บอกตรง ๆ + คำเตือนทางการ */
export function TrustBadgesView({ t, lang, b }: { t: Dict; lang: "th" | "en"; b: TrustBadges }) {
  const items: { key: string; icon: typeof BadgeCheck; text: string }[] = [];
  if (b.agent) items.push({ key: "agent", icon: BadgeCheck, text: t.badge_agent });
  else if (b.identity) items.push({ key: "identity", icon: BadgeCheck, text: t.badge_identity });
  if (b.title) items.push({ key: "title", icon: FileCheck2, text: `${t.badge_title} · ${new Date(b.title).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium" })}` });
  if (b.fresh) items.push({ key: "fresh", icon: CalendarCheck, text: t.badge_fresh });
  if (b.license) items.push({ key: "license", icon: ShieldCheck, text: t.badge_license });
  return (
    <section aria-label={t.trust_title} data-testid="trust" data-level={b.level}>
      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {items.map((i) => <li key={i.key} data-testid={`badge-${i.key}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-medium text-primary"><i.icon aria-hidden className="size-4" />{i.text}</li>)}
        </ul>
      ) : <p className="text-sm text-muted" data-testid="badge-none">{t.badge_none}</p>}
      <p className="mt-3 flex items-start gap-2 rounded-2xl bg-gold-light/40 px-4 py-3 text-sm text-navy" data-testid="official-warning">
        <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" /><span><b>{t.official_warning_title}:</b> {t.official_warning}</span>
      </p>
    </section>
  );
}
