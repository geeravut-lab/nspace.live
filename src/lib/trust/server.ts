import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { trustBadges, type TrustBadges } from "./badges";

export const DOCS_BUCKET = "private-docs";
export const MAX_DOC_BYTES = 4 * 1024 * 1024; // เพดานคำขอของ Vercel ~4.5 MB
export const MAX_DOCS = 6;

/** ป้ายของประกาศ: ใช้เฉพาะสิ่งที่ "ผ่านการตรวจจริง" (timestamp ที่ตั้งโดยเจ้าหน้าที่) */
export async function badgesForListing(l: { owner_id: string; title_verified_at: string | null; last_confirmed_at: string | null; id: string }): Promise<TrustBadges> {
  const admin = supabaseAdmin();
  const [{ data: p }, { data: offers }] = await Promise.all([
    admin.from("profiles").select("identity_verified_at, agent_verified_at").eq("id", l.owner_id).maybeSingle(),
    admin.from("listing_offers").select("license_status").eq("listing_id", l.id).eq("offer_type", "rent_short").eq("active", true),
  ]);
  return trustBadges({
    ownerIdentityVerifiedAt: p?.identity_verified_at ?? null,
    ownerAgentVerifiedAt: p?.agent_verified_at ?? null,
    titleVerifiedAt: l.title_verified_at,
    lastConfirmedAt: l.last_confirmed_at,
    shortStayLicenseVerified: (offers ?? []).some((o) => o.license_status === "verified"),
  });
}

/** ตรวจชนิดไฟล์จากไบต์จริง: JPEG / PNG / WebP / PDF */
export function sniffDoc(b: Buffer): { ext: "jpg" | "png" | "webp" | "pdf"; mime: string } | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (b.subarray(0, 5).toString("ascii") === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  return null;
}
