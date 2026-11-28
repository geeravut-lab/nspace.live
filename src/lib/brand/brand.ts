// ชื่อ/โลโก้/ไอคอนของแพลตฟอร์มที่แอดมินตั้งได้ — ฟังก์ชันบริสุทธิ์ (ทดสอบได้ ไม่แตะ I/O)
// ดู docs/BRANDING-KNOWLEDGE.md

export const DEFAULT_BRAND_NAME_TH = "NSpace.live";
export const DEFAULT_BRAND_NAME_EN = "NSpace.live";
export const DEFAULT_SHORT_NAME = "NSpace";
export const DEFAULT_TAGLINE = "Live · Space · Invest";

export type BrandImageKind = "logo" | "favicon";
export type BrandImageRef = { mime: string; version: number };

export type Brand = {
  nameTh: string;
  nameEn: string;
  shortName: string;
  tagline: string;
  logo: BrandImageRef | null;
  favicon: BrandImageRef | null;
};

export const DEFAULT_BRAND: Brand = {
  nameTh: DEFAULT_BRAND_NAME_TH,
  nameEn: DEFAULT_BRAND_NAME_EN,
  shortName: DEFAULT_SHORT_NAME,
  tagline: DEFAULT_TAGLINE,
  logo: null,
  favicon: null,
};

export const LOGO_MAX_BYTES = 1024 * 1024;
export const FAVICON_MAX_BYTES = 512 * 1024;
export const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;

/** ชื่อแบรนด์ที่รับได้: 1–40 ตัวอักษร บรรทัดเดียว ห้าม < > และอักขระควบคุม */
export function validBrandName(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (s.length < 1 || [...s].length > 40) return false;
  if (/[<>\u0000-\u001f\u007f]/.test(s)) return false;
  return true;
}

function parseImageRef(v: unknown): BrandImageRef | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.mime !== "string" || !(IMAGE_MIMES as readonly string[]).includes(o.mime)) return null;
  if (typeof o.version !== "number" || !Number.isFinite(o.version) || o.version <= 0) return null;
  return { mime: o.mime, version: Math.trunc(o.version) };
}

/** อ่านแบบใจกว้าง: ช่องไหนหาย/ผิดรูป = ค่าเริ่มต้น (แถวเสียต้องไม่ทำให้ทุกหน้าพัง) */
export function parseBrand(raw: unknown): Brand {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const pick = (k: string, d: string) => (validBrandName(o[k]) ? (o[k] as string).trim() : d);
  return {
    nameTh: pick("name_th", DEFAULT_BRAND.nameTh),
    nameEn: pick("name_en", DEFAULT_BRAND.nameEn),
    shortName: pick("short_name", DEFAULT_BRAND.shortName),
    tagline: pick("tagline", DEFAULT_BRAND.tagline),
    logo: parseImageRef(o.logo),
    favicon: parseImageRef(o.favicon),
  };
}

/** เขียนเฉพาะที่ต่างจากค่าเริ่มต้น — {} = ใช้ของระบบทั้งหมด */
export function brandToColumn(b: Brand): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (b.nameTh !== DEFAULT_BRAND.nameTh) out.name_th = b.nameTh;
  if (b.nameEn !== DEFAULT_BRAND.nameEn) out.name_en = b.nameEn;
  if (b.shortName !== DEFAULT_BRAND.shortName) out.short_name = b.shortName;
  if (b.tagline !== DEFAULT_BRAND.tagline) out.tagline = b.tagline;
  if (b.logo) out.logo = b.logo;
  if (b.favicon) out.favicon = b.favicon;
  return out;
}

export function brandName(b: Brand, lang: "th" | "en"): string {
  return lang === "en" ? b.nameEn : b.nameTh;
}

/**
 * สลับชื่อเริ่มต้นในข้อความเป็นชื่อที่แอดมินตั้ง — regex เดียว ครั้งเดียว
 * (สลับทีละชื่อจะสลับซ้ำเมื่อชื่อใหม่มีชื่อเก่าอยู่ข้างใน)
 */
export function applyBrandNames(text: string, b: Brand, lang: "th" | "en"): string {
  const full = brandName(b, lang);
  if (full === DEFAULT_BRAND_NAME_TH && b.shortName === DEFAULT_SHORT_NAME) return text;
  return text.replace(/NSpace\.live|NSpace/g, (m) => (m === "NSpace.live" ? full : b.shortName));
}

/** อ่านกว้าง×สูงจาก header PNG (IHDR) — null ถ้าไม่ใช่ PNG */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || !sig.every((v, i) => bytes[i] === v)) return null;
  const ihdr = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (ihdr !== "IHDR") return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: dv.getUint32(16), height: dv.getUint32(20) };
}

/** ชนิดรูปจากไบต์จริง (ไม่เชื่อนามสกุล/Content-Type ของผู้ส่ง) */
export function sniffImageMime(bytes: Uint8Array): (typeof IMAGE_MIMES)[number] | null {
  if (pngSize(bytes)) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export type ImageCheck = { ok: true; mime: (typeof IMAGE_MIMES)[number] } | { ok: false; code: string };

export function checkLogo(bytes: Uint8Array): ImageCheck {
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, code: "err_image_too_big" };
  const mime = sniffImageMime(bytes);
  if (!mime) return { ok: false, code: "err_image_type" };
  return { ok: true, mime };
}

export function checkFavicon(bytes: Uint8Array): ImageCheck {
  if (bytes.length > FAVICON_MAX_BYTES) return { ok: false, code: "err_image_too_big" };
  const size = pngSize(bytes);
  if (!size) return { ok: false, code: "err_favicon_png" };
  if (size.width !== size.height) return { ok: false, code: "err_favicon_square" };
  if (size.width < 192 || size.width > 1024) return { ok: false, code: "err_favicon_size" };
  return { ok: true, mime: "image/png" };
}

export function brandImagePath(kind: BrandImageKind, ref: BrandImageRef): string {
  const ext = ref.mime === "image/png" ? "png" : ref.mime === "image/webp" ? "webp" : "jpg";
  return `${kind}-${ref.version}.${ext}`;
}

/** URL ที่ใช้ในหน้า/metadata — ใส่ ?v= เพื่อให้เบราว์เซอร์เห็นรูปใหม่ทันที */
export function brandImageUrl(kind: BrandImageKind, b: Brand): string {
  const ref = kind === "logo" ? b.logo : b.favicon;
  return ref ? `/brand/${kind}?v=${ref.version}` : `/brand/${kind}`;
}

export const BUILTIN = {
  logo: "/brand/default/logo-full-transparent.png",
  logoOnLight: "/brand/default/logo-full-onlight.png",
  mark: "/brand/default/logo-mark-transparent.png",
  favicon: "/brand/default/icon-512.png",
  faviconIco: "/brand/default/favicon.ico",
  icon192: "/brand/default/icon-192.png",
  icon512: "/brand/default/icon-512.png",
  maskable512: "/brand/default/icon-maskable-512.png",
  apple: "/brand/default/apple-touch-icon.png",
  og: "/brand/default/og-default.png",
} as const;
