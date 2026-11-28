import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getT } from "@/lib/i18n/server";
import { originAllowed, signEmbedSession, type Brand } from "@/lib/api/embed";
import { EmbedForm } from "./EmbedForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Feng shui", robots: { index: false, follow: false } };

/** widget white-label: โหลดได้เฉพาะเมื่อ Referer (หน้าที่ฝัง) อยู่ใน allowed_origins ของพาร์ตเนอร์ */
export default async function EmbedPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const token = (sp.t ?? "").slice(0, 64);
  if (!/^[0-9a-f]{36}$/.test(token)) notFound();
  const { data: p } = await supabaseAdmin().from("api_partners").select("id, name, status, allowed_origins, brand, monthly_quota").eq("widget_token", token).maybeSingle();
  if (!p || p.status !== "active") notFound();
  const referer = (await headers()).get("referer");
  if (!originAllowed(referer, p.allowed_origins as string[])) notFound();
  const { t } = await getT();
  const lang = sp.lang === "th" ? "th" : "en";
  const brand = (p.brand ?? {}) as Brand;
  return <EmbedForm t={t} lang={lang} session={signEmbedSession(p.id)} brand={{ name: brand.name ?? p.name, color: brand.color ?? null, logo: brand.logo_url ?? null, powered: brand.powered_by !== false }} />;
}
