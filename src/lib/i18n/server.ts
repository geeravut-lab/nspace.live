import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { dictFor, DEFAULT_LANG, isUiLang, contentLang, type Dict, type Lang, type UiLang } from "./dict";
import { loadBrand } from "@/lib/brand/server";
import { applyBrandNames, type Brand } from "@/lib/brand/brand";

export const LANG_COOKIE = "ns_lang";

/** ภาษา: cookie ก่อน → Accept-Language → ไทย */
export const getUiLang = cache(async (): Promise<UiLang> => {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isUiLang(c)) return c;
  const al = (await headers()).get("accept-language") ?? "";
  if (/^zh\b/i.test(al.trim())) return "zh";
  if (/^en\b/i.test(al.trim())) return "en";
  return DEFAULT_LANG;
});
/** ภาษาเนื้อหา (th|en) — จีนใช้เนื้อหาอังกฤษ */
export const getLang = cache(async (): Promise<Lang> => contentLang(await getUiLang()));

const brandedCache = new Map<string, Dict>();

/** พจนานุกรมที่สลับชื่อแอปเป็นชื่อที่แอดมินตั้งแล้ว (cache ต่อภาษา+ชื่อ) */
export function brandedDict(ui: UiLang, brand: Brand): Dict {
  const lang = contentLang(ui);
  const key = `${ui}|${brand.nameTh}|${brand.nameEn}|${brand.shortName}`;
  const hit = brandedCache.get(key);
  if (hit) return hit;
  const src = dictFor(ui);
  const out = {} as Dict;
  for (const k of Object.keys(src) as (keyof Dict)[]) out[k] = applyBrandNames(src[k], brand, lang);
  if (brandedCache.size > 50) brandedCache.clear();
  brandedCache.set(key, out);
  return out;
}

export const getT = cache(async (): Promise<{ t: Dict; lang: Lang; ui: UiLang; brand: Brand }> => {
  const [ui, brand] = await Promise.all([getUiLang(), loadBrand()]);
  return { t: brandedDict(ui, brand), lang: contentLang(ui), ui, brand };
});
