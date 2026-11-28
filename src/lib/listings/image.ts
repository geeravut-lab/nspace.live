import "server-only";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import path from "node:path";

// ประมวลผลรูปประกาศฝั่ง server: ตรวจชนิดจากไบต์ · หมุนตาม EXIF · ย่อ · ใส่ลายน้ำโลโก้ · แปลงเป็น WebP · ลบ metadata (รวมพิกัด GPS)
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // เพดานตัวอย่างคำขอของ Vercel ~4.5 MB (หน้าเว็บย่อรูปก่อนส่ง)
const FULL_MAX = 1920;
const THUMB_W = 640;

let wmCache: Buffer | null = null;
async function watermarkSource(): Promise<Buffer> {
  if (!wmCache) wmCache = await readFile(path.join(process.cwd(), "public/brand/default/logo-mark-transparent.png"));
  return wmCache;
}

export function sniffImage(b: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export type ProcessedImage = { full: Buffer; thumb: Buffer; width: number; height: number };

export async function processListingImage(input: Buffer, opts: { watermark: boolean }): Promise<ProcessedImage> {
  const base = sharp(input, { failOn: "error", limitInputPixels: 80_000_000 }).rotate();
  const resized = await base.clone().resize({ width: FULL_MAX, height: FULL_MAX, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const { width, height } = resized.info;
  let pipeline = sharp(resized.data);
  if (opts.watermark && width >= 300) {
    const wmW = Math.max(72, Math.min(260, Math.round(width * 0.13)));
    const wm = await sharp(await watermarkSource())
      .resize({ width: wmW })
      .ensureAlpha()
      .linear([1, 1, 1, 0.55], [0, 0, 0, 0]) // โปร่งใส ~55%
      .png()
      .toBuffer({ resolveWithObject: true });
    const margin = Math.round(width * 0.025);
    pipeline = pipeline.composite([{ input: wm.data, left: Math.max(0, width - wm.info.width - margin), top: Math.max(0, height - wm.info.height - margin) }]);
  }
  const full = await pipeline.webp({ quality: 80, effort: 4 }).toBuffer(); // ไม่ withMetadata → ตัด EXIF/GPS ทิ้ง
  const thumb = await sharp(full).resize({ width: THUMB_W, withoutEnlargement: true }).webp({ quality: 72, effort: 4 }).toBuffer();
  return { full, thumb, width, height };
}
