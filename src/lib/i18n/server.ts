import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DICTS, DEFAULT_LANG, isLang, type Dict, type Lang } from "./dict";
import { loadBrand } from "@/lib/brand/server";
import { applyBrandNames, type Brand } from "@/lib/brand/brand";

export const LANG_COOKIE = "ns_lang";

/** ภาษา: cookie ก่อน → Accept-Language → ไทย */
export const getLang = cache(async (): Promise<Lang> => {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  const al = (await headers()).get("accept-language") ?? "";
  if (/^en\b/i.test(al.trim())) return "en";
  return DEFAULT_LANG;
});

const brandedCache = new Map<string, Dict>();

/** พจนานุกรมที่สลับชื่อแอปเป็นชื่อที่แอดมินตั้งแล้ว (cache ต่อภาษา+ชื่อ) */
export function brandedDict(lang: Lang, brand: Brand): Dict {
  const key = `${lang}|${brand.nameTh}|${brand.nameEn}|${brand.shortName}`;
  const hit = brandedCache.get(key);
  if (hit) return hit;
  const src = DICTS[lang];
  const out = {} as Dict;
  for (const k of Object.keys(src) as (keyof Dict)[]) out[k] = applyBrandNames(src[k], brand, lang);
  if (brandedCache.size > 50) brandedCache.clear();
  brandedCache.set(key, out);
  return out;
}

export const getT = cache(async (): Promise<{ t: Dict; lang: Lang; brand: Brand }> => {
  const [lang, brand] = await Promise.all([getLang(), loadBrand()]);
  return { t: brandedDict(lang, brand), lang, brand };
});
