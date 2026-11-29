import { MOUNTAIN_NAMES, SECTORS, mountainIndex, sectorOf, type Sector } from "./data";

/** สีประจำทิศบนหน้าปัด (หน้าปัดเป็นพื้นกรมท่าเข้มเสมอ ไม่เปลี่ยนตามธีม) */
export const SECTOR_COLOR: Record<Sector, string> = {
  N: "#6aa9ff", NE: "#c9a37a", E: "#6ee08a", SE: "#7fe0a0", S: "#ff7a6b", SW: "#d8b383", W: "#d5dadf", NW: "#c3c9d0",
};

/** องศากลางของภูเขาลำดับที่ i (0 = 壬 ครอบคลุม 337.5–352.5° กลาง 345°) */
export const mountainCenter = (i: number) => (345 + 15 * i) % 360;

/** ป้ายแบบแอปหลอแปนทั่วไป เช่น 246° → SW3 · 申 */
export function mountainTag(deg: number) {
  const idx = mountainIndex(deg);
  const sector = sectorOf(deg);
  const sub = (idx % 3) + 1;
  return { idx, sector, sub, code: `${sector}${sub}`, name: MOUNTAIN_NAMES[idx] };
}

export { SECTORS };
