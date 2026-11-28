import type { MetadataRoute } from "next";
import { loadBrand } from "@/lib/brand/server";
import { brandImageUrl, BUILTIN } from "@/lib/brand/brand";

export const dynamic = "force-dynamic";

/** manifest ตามแบรนด์ที่แอดมินตั้ง — มีไอคอนของแอดมินใช้ของแอดมิน ไม่งั้นชุดในตัว + maskable */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = await loadBrand();
  const icons: MetadataRoute.Manifest["icons"] = brand.favicon
    ? [{ src: brandImageUrl("favicon", brand), sizes: "any", type: "image/png", purpose: "any" }]
    : [
        { src: BUILTIN.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: BUILTIN.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: BUILTIN.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ];
  return {
    id: "/",
    name: brand.nameTh,
    short_name: brand.shortName,
    description: brand.tagline,
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0f2a3f",
    theme_color: "#0f2a3f",
    lang: "th",
    categories: ["business", "lifestyle"],
    icons,
    shortcuts: [
      { name: "ค้นหา / Search", url: "/search", icons: [{ src: BUILTIN.icon192, sizes: "192x192" }] },
      { name: "ฮวงจุ้ย / Feng Shui", url: "/match", icons: [{ src: BUILTIN.icon192, sizes: "192x192" }] },
    ],
  };
}
