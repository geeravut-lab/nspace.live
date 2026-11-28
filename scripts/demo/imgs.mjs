// รูปทรัพย์เดโม: ตัด/ปรับโทนจากภาพเสมือนจริงที่สร้างไว้ (scripts/demo/assets) เป็นหลายมุม
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const SRC = { house: "house.webp", condo: "condo.webp", villa: "villa.webp", hero: "hero.webp", land: "land.jpg", solar: "solar.jpg", shophouse: "shophouse.jpg", office: "office.jpg", retail: "retail.jpg", warehouse: "warehouse.jpg", factory: "factory.jpg", hotel: "hotel.jpg" };
const buf = {};
const get = (k) => (buf[k] ??= readFileSync(join(here, "assets", SRC[k])));
const generic = (s) => [[s, 0, 0, 1, 1], [s, 0, 0.05, 0.65, 0.9], [s, 0.35, 0.05, 0.65, 0.9, true], [s, 0.15, 0.15, 0.7, 0.7, false, 1.05, 1.08]];
// [แหล่ง, left, top, width, height (สัดส่วน), flip, brightness, saturation]
export const VARIANTS = {
  house: [["house", 0, 0, 1, 1], ["house", 0, 0.05, 0.62, 0.85], ["house", 0.35, 0.05, 0.62, 0.85, true], ["house", 0.15, 0.2, 0.7, 0.7, false, 1.06, 1.1]],
  condo: [["condo", 0, 0, 1, 1], ["condo", 0.1, 0, 0.7, 0.85], ["condo", 0.3, 0.1, 0.7, 0.85, true], ["condo", 0.2, 0.3, 0.6, 0.6, false, 1.05, 1.08]],
  villa: [["hero", 0, 0, 1, 0.68], ["hero", 0.27, 0.38, 0.38, 0.26], ["hero", 0.18, 0.58, 0.8, 0.42], ["villa", 0, 0, 1, 1]],
  ...Object.fromEntries(["land", "solar", "shophouse", "office", "retail", "warehouse", "factory", "hotel"].map((k) => [k, generic(k)])),
};
export async function render(v, thumb) {
  const [src, l, t, w, h, flip, br = 1, sat = 1] = v;
  const b = get(src);
  const m = await sharp(b).metadata();
  let img = sharp(b).extract({ left: Math.round(l * m.width), top: Math.round(t * m.height), width: Math.round(w * m.width), height: Math.round(h * m.height) });
  if (flip) img = img.flop();
  img = img.resize(thumb ? 480 : 1600, thumb ? 320 : 1067, { fit: "cover", kernel: "lanczos3" }).modulate({ brightness: br, saturation: sat }).sharpen({ sigma: 0.6 });
  return img.webp({ quality: thumb ? 72 : 84 }).toBuffer();
}
