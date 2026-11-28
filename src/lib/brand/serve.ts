import "server-only";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadBrand, BRAND_BUCKET } from "./server";
import { BUILTIN, brandImagePath, type BrandImageKind } from "./brand";

/** เสิร์ฟรูปแบรนด์จาก bucket ส่วนตัว — ไม่มีรูปของแอดมิน = 307 ไปรูปในตัว; ETag ตาม version */
export async function serveBrandImage(kind: BrandImageKind, req: Request): Promise<Response> {
  const brand = await loadBrand();
  const ref = kind === "logo" ? brand.logo : brand.favicon;
  const fallback = kind === "logo" ? BUILTIN.logo : BUILTIN.favicon;
  if (!ref) {
    return NextResponse.redirect(new URL(fallback, req.url), {
      status: 307,
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }
  const etag = `"${kind}-${ref.version}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "public, max-age=60, must-revalidate" } });
  }
  const { data, error } = await supabaseAdmin().storage.from(BRAND_BUCKET).download(brandImagePath(kind, ref));
  if (error || !data) {
    console.error("[brand] serve failed:", error?.message);
    return NextResponse.redirect(new URL(fallback, req.url), { status: 307 });
  }
  return new Response(await data.arrayBuffer(), {
    status: 200,
    headers: {
      "Content-Type": ref.mime,
      ETag: etag,
      "Cache-Control": "public, max-age=60, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
