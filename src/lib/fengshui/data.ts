// ข้อมูลอ้างอิงฮวงจุ้ย — ตรงกับ docs/FENG-SHUI-KNOWLEDGE.md (ข้อ 2–7) ทุกค่า
// ⚠️ ฮวงจุ้ยเป็นความเชื่อ/วัฒนธรรม ไม่ใช่ข้อเท็จจริงทางวิทยาศาสตร์ — ดูข้อความปฏิเสธความรับผิดท้ายไฟล์
export const SECTORS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Sector = (typeof SECTORS)[number];
export type Palace = Sector | "C";
export type Element = "wood" | "fire" | "earth" | "metal" | "water";

/** ลำดับการเหินของดาว (Lo Shu path): C → NW → W → NE → S → N → SW → E → SE */
export const FLIGHT_ORDER: Palace[] = ["C", "NW", "W", "NE", "S", "N", "SW", "E", "SE"];
/** ภาคดั้งเดิมของเลขดาวในผังโลซู */
export const HOME_PALACE: Record<number, Palace> = { 1: "N", 2: "SW", 3: "E", 4: "SE", 5: "C", 6: "NW", 7: "W", 8: "NE", 9: "S" };

/** ทิศนั่ง → กัวบ้าน (ข้อ 3.2) */
export const HOUSE_GUA: Record<Sector, { sitKua: number; name: string; element: Element; group: "east" | "west" }> = {
  N: { sitKua: 1, name: "Kan", element: "water", group: "east" },
  NE: { sitKua: 8, name: "Gen", element: "earth", group: "west" },
  E: { sitKua: 3, name: "Zhen", element: "wood", group: "east" },
  SE: { sitKua: 4, name: "Xun", element: "wood", group: "east" },
  S: { sitKua: 9, name: "Li", element: "fire", group: "east" },
  SW: { sitKua: 2, name: "Kun", element: "earth", group: "west" },
  W: { sitKua: 7, name: "Dui", element: "metal", group: "west" },
  NW: { sitKua: 6, name: "Qian", element: "metal", group: "west" },
};

export const KUA_ELEMENT: Record<number, Element> = { 1: "water", 2: "earth", 3: "wood", 4: "wood", 5: "earth", 6: "metal", 7: "metal", 8: "earth", 9: "fire" };
export const KUA_GROUP: Record<number, "east" | "west"> = { 1: "east", 3: "east", 4: "east", 9: "east", 2: "west", 5: "west", 6: "west", 7: "west", 8: "west" };

export type MansionStar = "sheng_qi" | "tian_yi" | "yan_nian" | "fu_wei" | "huo_hai" | "wu_gui" | "liu_sha" | "jue_ming";
export const MANSION_SCORE: Record<MansionStar, number> = { sheng_qi: 4, tian_yi: 3, yan_nian: 2, fu_wei: 1, huo_hai: -1, wu_gui: -2, liu_sha: -3, jue_ming: -4 };
const M: MansionStar[] = ["sheng_qi", "tian_yi", "yan_nian", "fu_wei", "huo_hai", "wu_gui", "liu_sha", "jue_ming"];
/** ตารางทิศตามเลขกัว (ข้อ 2.4): [生氣, 天醫, 延年, 伏位, 禍害, 五鬼, 六煞, 絕命] */
const KUA_DIRS: Record<number, Sector[]> = {
  1: ["SE", "E", "S", "N", "W", "NE", "NW", "SW"],
  2: ["NE", "W", "NW", "SW", "E", "SE", "S", "N"],
  3: ["S", "N", "SE", "E", "SW", "NW", "NE", "W"],
  4: ["N", "S", "E", "SE", "NW", "SW", "W", "NE"],
  6: ["W", "NE", "SW", "NW", "SE", "E", "N", "S"],
  7: ["NW", "SW", "NE", "W", "N", "S", "SE", "E"],
  8: ["SW", "NW", "W", "NE", "S", "N", "E", "SE"],
  9: ["E", "SE", "N", "S", "NE", "W", "SW", "NW"],
};
/** kua 5: ชาย→2, หญิง→8 (แปลงก่อนเรียก) */
export function mansionOf(kua: number, sector: Sector): MansionStar {
  const row = KUA_DIRS[kua];
  return M[row.indexOf(sector)];
}
export function mansionTable(kua: number): Record<Sector, MansionStar> {
  return Object.fromEntries(SECTORS.map((s) => [s, mansionOf(kua, s)])) as Record<Sector, MansionStar>;
}

/** องศา → ภาคทิศ (45° ต่อทิศ; N = 337.5–22.5) */
export function sectorOf(deg: number): Sector {
  return SECTORS[Math.floor((((deg % 360) + 360) % 360 + 22.5) / 45) % 8];
}
/** ดัชนีภูเขา 0–23 เริ่มจาก 壬 (337.5°); ภาค = floor(idx/3), ลำดับย่อย k = idx%3 (0 地, 1 天, 2 人) */
export function mountainIndex(deg: number): number {
  return Math.floor(((((deg - 337.5) % 360) + 360) % 360) / 15);
}
export const MOUNTAIN_NAMES = ["壬", "子", "癸", "丑", "艮", "寅", "甲", "卯", "乙", "辰", "巽", "巳", "丙", "午", "丁", "未", "坤", "申", "庚", "酉", "辛", "戌", "乾", "亥"] as const;
export function mountainPalace(idx: number): Sector {
  return SECTORS[Math.floor(idx / 3) % 8];
}
/** หยิน/หยางของภูเขาลำดับ k ในภาคนั้น: ภาคหลัก (N,E,S,W) = + − − ; ภาคเฉียง = − + + */
export function polarity(palace: Palace, k: number): 1 | -1 {
  const diagonal = palace === "NE" || palace === "SE" || palace === "SW" || palace === "NW";
  const plus = diagonal ? k !== 0 : k === 0;
  return plus ? 1 : -1;
}
export const OPPOSITE: Record<Sector, Sector> = { N: "S", S: "N", E: "W", W: "E", NE: "SW", SW: "NE", SE: "NW", NW: "SE" };

// ─── ดาวเหิน ───
export const STAR_SCORE: Record<number, number> = { 9: 3, 1: 2, 8: 1, 2: 0, 6: 0, 7: -1, 4: -1, 3: -2, 5: -4 };
/** คู่ดาว (ข้อ 4.8) — ไม่เรียงลำดับ */
export const PAIR_SCORE: Record<string, number> = {
  "1-6": 2, "1-4": 1, "1-9": 2, "8-9": 2, "2-8": 1, "6-8": 1, "4-9": 1, "3-8": -1,
  "2-5": -5, "5-9": -4, "2-3": -3, "3-7": -3, "6-7": -3, "7-9": -3, "2-7": -2, "6-9": -2, "4-7": -2,
};
export const pairKey = (a: number, b: number) => (a <= b ? `${a}-${b}` : `${b}-${a}`);

// ─── ธาตุ ───
const GENERATES: Record<Element, Element> = { wood: "fire", fire: "earth", earth: "metal", metal: "water", water: "wood" };
const CONTROLS: Record<Element, Element> = { wood: "earth", earth: "water", water: "fire", fire: "metal", metal: "wood" };
export function elementRelation(house: Element, owner: Element): { score: number; kind: "same" | "house_generates_owner" | "owner_generates_house" | "house_controls_owner" | "owner_controls_house" } {
  if (house === owner) return { score: 3, kind: "same" };
  if (GENERATES[house] === owner) return { score: 4, kind: "house_generates_owner" };
  if (GENERATES[owner] === house) return { score: -1, kind: "owner_generates_house" };
  if (CONTROLS[house] === owner) return { score: -4, kind: "house_controls_owner" };
  return { score: 1, kind: "owner_controls_house" };
}

// ─── ที่ดิน ───
export const LAND_SHAPES = ["square", "rectangle", "rectangle_wide", "money_bag", "cut_tail", "triangle", "l_shape", "irregular", "flag", "round_oval"] as const;
export type LandShape = (typeof LAND_SHAPES)[number];
export const LAND_SHAPE_SCORE: Record<LandShape, number> = { square: 8, rectangle: 6, rectangle_wide: 3, money_bag: 6, cut_tail: -5, triangle: -8, l_shape: -3, irregular: -4, flag: -2, round_oval: 0 };

// ─── Form School checklist (ข้อ 5) — id · กลุ่ม · ผล(+1/−1) · น้ำหนัก 1–5 · ไทย · English · วิธีแก้ ───
export type FlagGroup = "land" | "road" | "water" | "back" | "nb" | "door" | "int";
export type FlagDef = { id: string; group: FlagGroup; sign: 1 | -1; w: number; th: string; en: string; fix?: string };
const F = (id: string, group: FlagGroup, sign: 1 | -1, w: number, th: string, en: string, fix?: string): FlagDef => ({ id, group, sign, w, th, en, fix });
export const FLAGS: FlagDef[] = [
  F("LAND_SQUARE_RECT", "land", 1, 4, "ที่ดินสี่เหลี่ยมจัตุรัส/ผืนผ้า", "Square or rectangular plot"),
  F("LAND_MONEY_BAG", "land", 1, 3, "หน้าแคบหลังกว้าง (ทรงถุงเงิน)", "Narrow front, wide back (money bag)"),
  F("LAND_BACK_HIGHER", "land", 1, 3, "ด้านหลังสูงกว่าด้านหน้า", "Back higher than front"),
  F("LAND_WIDE_FRONT_NARROW_BACK", "land", -1, 3, "หน้ากว้างหลังแคบ (ทรัพย์รั่ว)", "Wide front, narrow back", "ปลูกต้นไม้/สร้างแนวปิดท้ายแปลง"),
  F("LAND_TRIANGLE", "land", -1, 5, "ที่ดินสามเหลี่ยม", "Triangular plot", "ตัดมุมแหลมเป็นสวน/ที่จอดรถ"),
  F("LAND_IRREGULAR", "land", -1, 3, "รูปทรงไม่สม่ำเสมอ", "Irregular shape", "จัดแนวใช้สอยให้เป็นสี่เหลี่ยม"),
  F("LAND_L_SHAPE", "land", -1, 3, "รูปตัว L / มุมขาด", "L-shaped / missing corner", "เติมมุมด้วยไฟ ต้นไม้ หรือศาลา"),
  F("LAND_FRONT_HIGHER", "land", -1, 3, "ด้านหน้าสูงกว่าหลัง", "Front higher than back", "ถมหลัง ทำกำแพงหนัก"),
  F("LAND_BELOW_ROAD", "land", -1, 4, "ที่ดินต่ำกว่าถนน", "Plot lower than the road", "ถมดิน ทำระบบระบายน้ำ"),
  F("LAND_DEAD_END_SOI", "land", -1, 2, "อยู่ท้ายซอยตัน", "At the end of a dead-end lane", "ไฟสว่าง ต้นไม้หน้าบ้าน"),
  F("LAND_HISTORY_BAD", "land", -1, 4, "ที่ดินเคยเป็นสุสาน/สนามรบ/เกิดเหตุร้าย", "Land with a grim history"),
  F("ROAD_CURVE_HUGGING", "road", 1, 4, "ถนนโค้งโอบเข้าหาบ้าน", "Road curves around the house"),
  F("ROAD_T_JUNCTION", "road", -1, 5, "ถนนพุ่งชน/ทางสามแพร่งหน้าบ้าน", "T-junction facing the house", "กำแพงทึบ ต้นไม้หนาแน่น"),
  F("ROAD_Y_JUNCTION", "road", -1, 4, "ทางแยก Y / บ้านอยู่ในง่าม", "Y-junction / house in the fork", "ต้นไม้หรือกำแพงที่ปลายแหลม"),
  F("ROAD_CURVE_CUTTING", "road", -1, 4, "ถนนโค้งหันหลังให้บ้าน (ใบมีด)", "Road curves away like a blade", "กำแพงทึบ แนวต้นไม้"),
  F("ROAD_ELEVATED", "road", -1, 3, "ทางด่วน/รถไฟฟ้าระดับหน้าต่าง", "Elevated road / rail at window level", "ม่านทึบ"),
  F("ROAD_SLOPE_AWAY", "road", -1, 2, "ถนนลาดลงจากหน้าบ้าน", "Road slopes away from the house", "ธรณีประตูสูง ต้นไม้"),
  F("ROAD_BOTH_SIDES", "road", -1, 2, "ถนนประกบหน้า-หลัง", "Roads on both front and back", "รั้วทึบด้านหลัง"),
  F("ROAD_BRIDGE_POINTING", "road", -1, 3, "สะพาน/ทางลาดชี้เข้าประตู", "Bridge or ramp pointing at the door"),
  F("WATER_FRONT_HUGGING", "water", 1, 4, "แม่น้ำ/คลองโค้งโอบด้านหน้า", "Water curving around the front"),
  F("WATER_FRONT_CLEAN_POOL", "water", 1, 3, "น้ำสะอาดด้านหน้า (สระ/บ่อ)", "Clean water in front"),
  F("WATER_NORTH_P9", "water", 1, 2, "มีน้ำ/ที่โล่งทิศเหนือ (ยุค 9)", "Water or open space to the north (Period 9)"),
  F("WATER_FLOW_STRAIGHT_AWAY", "water", -1, 3, "น้ำไหลตรงออกจากหน้าบ้าน", "Water flows straight away from the door"),
  F("WATER_BEHIND", "water", -1, 3, "น้ำอยู่หลังบ้าน (ขาดพนัก)", "Water behind the house", "กำแพงทึบ/ต้นไม้สูงด้านหลัง"),
  F("WATER_STAGNANT_DIRTY", "water", -1, 3, "น้ำเน่า/น้ำขัง", "Stagnant or polluted water"),
  F("WATER_FLOOD_RISK", "water", -1, 4, "พื้นที่น้ำท่วมซ้ำ", "Flood-prone area"),
  F("BACK_SUPPORT", "back", 1, 4, "ด้านหลังมีพนักพิง (อาคารสูง/เนิน/ต้นไม้)", "Solid backing behind the house"),
  F("FRONT_OPEN_MINGTANG", "back", 1, 4, "ด้านหน้าโล่ง มีลานรับชี่", "Open bright hall in front"),
  F("DRAGON_HIGHER", "back", 1, 2, "ฝั่งมังกร (ซ้าย) สูงกว่าฝั่งเสือ", "Dragon side higher than tiger side"),
  F("BACK_EMPTY", "back", -1, 3, "ด้านหลังโล่ง/ลาด/ถนน (ไม่มีพนัก)", "No backing behind", "ต้นไม้สูง/กำแพงทึบ"),
  F("FRONT_BLOCKED", "back", -1, 3, "อาคารสูง/กำแพงชิดหน้าบ้าน", "Tall building or wall crowding the front", "ไฟส่องสว่าง"),
  F("TIGER_HIGHER", "back", -1, 2, "ฝั่งเสือสูง/คึกคักกว่าฝั่งมังกร", "Tiger side higher or busier"),
  F("SANDWICHED_TALL", "back", -1, 2, "อาคารเตี้ยถูกตึกสูงขนาบ", "Low building squeezed between tall ones"),
  F("NB_SCHOOL_PARK", "nb", 1, 2, "ใกล้สวนสาธารณะ/โรงเรียน", "Near a park or school"),
  F("NB_CREMATORIUM_CEMETERY", "nb", -1, 4, "ติดเมรุ/สุสาน/ป่าช้า", "Next to a crematorium or cemetery", "ต้นไม้หนา ไม่เปิดหน้าต่างเข้าหา"),
  F("NB_HOSPITAL", "nb", -1, 3, "ติด/ตรงข้ามโรงพยาบาล", "Next to or facing a hospital"),
  F("NB_POLICE_FIRE_COURT", "nb", -1, 2, "ใกล้สถานีตำรวจ/ดับเพลิง/ศาล/เรือนจำ", "Near police, fire station, court or prison"),
  F("NB_POWER_POLE_DOOR", "nb", -1, 4, "เสาไฟ/เสาโทรศัพท์ตรงประตู", "Power pole facing the door", "เลื่อนประตู ปลูกต้นไม้บัง"),
  F("NB_TRANSFORMER", "nb", -1, 4, "หม้อแปลงไฟฟ้าติดบ้าน/ตรงประตู", "Transformer next to the house"),
  F("NB_HIGH_VOLTAGE", "nb", -1, 4, "สายไฟแรงสูงพาดผ่าน/ใกล้", "High-voltage lines nearby"),
  F("NB_TELECOM_TOWER", "nb", -1, 3, "เสาสัญญาณสูงแหลมใกล้บ้าน", "Telecom tower nearby"),
  F("NB_SHARP_CORNER", "nb", -1, 4, "มุมอาคาร/หลังคาจั่ว/ป้ายแหลมชี้เข้าบ้าน", "Sharp corners pointing at the house", "ต้นไม้บัง กระจกนูน"),
  F("NB_HEAVEN_CUT", "nb", -1, 4, "ช่องแคบระหว่างตึกสูงตรงหน้าบ้าน", "Narrow gap between tall buildings in front"),
  F("NB_REFLECTIVE_GLASS", "nb", -1, 3, "ผนังกระจกสะท้อนแสงเข้าบ้าน", "Reflective glass facade glaring in"),
  F("NB_GARBAGE_SEWAGE", "nb", -1, 3, "ที่ทิ้งขยะ/บ่อบำบัด/ตลาดสดใกล้ทางเข้า", "Garbage dump or sewage nearby"),
  F("NB_GAS_STATION", "nb", -1, 2, "ปั๊มน้ำมัน/คลังก๊าซติดกัน", "Gas station next door"),
  F("NB_BIG_TREE_DOOR", "nb", -1, 3, "ต้นไม้ใหญ่ตรงหน้าประตูพอดี", "Large tree directly in front of the door", "ตัดแต่ง/ย้ายประตู"),
  F("NB_CONSTRUCTION", "nb", -1, 2, "ไซต์ก่อสร้างติดกัน", "Construction site next door"),
  F("NB_BAR_NIGHTLIFE", "nb", -1, 2, "สถานบันเทิงกลางคืน/บ่อน", "Nightlife venue nearby"),
  F("NB_CHIMNEY_FACTORY", "nb", -1, 3, "ปล่องควัน/โรงงานมลพิษ", "Smokestack or polluting factory"),
  F("DOOR_FAVORABLE_SECTOR", "door", 1, 4, "ประตูหลักอยู่ทิศดีของเจ้าของ", "Main door in a favourable direction"),
  F("DOOR_BRIGHT_SPACIOUS", "door", 1, 3, "หน้าประตูกว้าง สว่าง สะอาด", "Bright, spacious entrance"),
  F("DOOR_TO_BACKDOOR", "door", -1, 4, "ประตูหน้าตรงประตูหลัง/หน้าต่าง (ทรัพย์ทะลุ)", "Front door in line with back door", "ฉากกั้น ต้นไม้ในร่ม"),
  F("DOOR_FACING_STAIRS", "door", -1, 4, "บันไดพุ่งตรงประตูหน้า", "Stairs facing the front door", "ฉากกั้น ปรับทิศบันได"),
  F("DOOR_FACING_TOILET", "door", -1, 3, "เปิดประตูเห็นห้องน้ำทันที", "Toilet visible from the door", "ปิดประตูห้องน้ำ ฉาก"),
  F("DOOR_FACING_KITCHEN", "door", -1, 2, "เปิดประตูเห็นเตาทันที", "Stove visible from the door"),
  F("DOOR_FACING_MIRROR", "door", -1, 3, "กระจกเงาตรงประตูหลัก", "Mirror facing the main door", "ย้ายกระจกไปผนังข้าง"),
  F("DOOR_FACING_PILLAR_WALL", "door", -1, 2, "ประตูเปิดเจอผนัง/เสาชิด", "Door opens onto a wall or pillar"),
  F("DOOR_FACING_DOOR", "door", -1, 2, "ประตูตรงประตูเพื่อนบ้าน/ห้องตรงข้าม", "Door directly opposite a neighbour's"),
  F("CONDO_LIFT_FACING_DOOR", "door", -1, 4, "ประตูห้องตรงลิฟต์", "Unit door facing the lift"),
  F("CONDO_LONG_CORRIDOR_END", "door", -1, 3, "ห้องสุดทางเดินยาว", "Unit at the end of a long corridor"),
  F("INT_GOOD_LIGHT_AIR", "int", 1, 3, "แสงธรรมชาติและลมผ่านดี", "Good natural light and airflow"),
  F("INT_BEDROOM_FAVORABLE", "int", 1, 3, "ห้องนอนใหญ่อยู่ทิศดีของเจ้าของ", "Master bedroom in a favourable direction"),
  F("INT_DESK_COMMAND", "int", 1, 2, "โต๊ะทำงานตำแหน่งบัญชาการ", "Desk in the command position"),
  F("INT_PROJECTION", "int", 1, 1, "ส่วนยื่นเพิ่มพื้นที่", "Projection adding space"),
  F("INT_STAIR_ODD_STEPS", "int", 1, 1, "ขั้นบันไดเลขคี่", "Odd number of stair steps"),
  F("INT_TOILET_CENTER", "int", -1, 4, "ห้องน้ำกลางบ้าน", "Toilet at the centre of the house", "ปิดประตู ระบายอากาศ ต้นไม้"),
  F("INT_TOILET_OVER_DOOR_BED", "int", -1, 3, "ห้องน้ำชั้นบนเหนือประตูหลัก/เตียง/เตา", "Upstairs toilet above the door, bed or stove"),
  F("INT_STOVE_SINK_ADJACENT", "int", -1, 3, "เตาติด/ตรงข้ามซิงก์หรือตู้เย็น (ไฟ-น้ำปะทะ)", "Stove beside or opposite sink/fridge", "คั่นด้วยเคาน์เตอร์/วัสดุไม้"),
  F("INT_STOVE_BACK_TOILET", "int", -1, 3, "เตาติดผนังห้องน้ำ", "Stove against a toilet wall"),
  F("INT_KITCHEN_CENTER", "int", -1, 3, "ครัวอยู่กลางบ้าน", "Kitchen at the centre of the house"),
  F("INT_BEAM_OVER", "int", -1, 3, "คานคร่อมเตียง/โต๊ะ/โซฟา", "Exposed beam over bed or desk", "ฝ้าปิด ย้ายเฟอร์นิเจอร์"),
  F("INT_BED_COFFIN", "int", -1, 3, "ปลายเท้าเตียงตรงประตูห้อง", "Bed foot facing the room door", "ย้ายเตียงเฉียงประตู"),
  F("INT_BED_UNDER_WINDOW", "int", -1, 2, "หัวเตียงชิดหน้าต่าง", "Bed headboard under a window"),
  F("INT_BED_MIRROR", "int", -1, 3, "กระจกเงาส่องเตียง", "Mirror facing the bed", "ปิดหรือย้าย"),
  F("INT_SPIRAL_STAIR_CENTER", "int", -1, 3, "บันไดวนกลางบ้าน", "Spiral staircase at the centre", "ปลูกต้นไม้ ไฟใต้บันได"),
  F("INT_MISSING_CORNER", "int", -1, 3, "มุมบ้านขาด", "Missing corner in the floor plan"),
  F("INT_DARK_CLUTTER", "int", -1, 2, "มืด รก อับชื้น", "Dark, cluttered or damp", "จัดระเบียบ เปิดไฟ ระบายอากาศ"),
  F("INT_CEILING_LOW_SLOPED", "int", -1, 2, "ฝ้าต่ำ/ลาดเอียงกดทับ", "Low or sloping ceiling"),
];
export const FLAG_BY_ID = new Map(FLAGS.map((f) => [f.id, f]));
export const FLAG_GROUPS_LOCATION: FlagGroup[] = ["land", "road", "water", "back", "nb"];
export const FLAG_GROUPS_INTERIOR: FlagGroup[] = ["door", "int"];

// ─── ศาสตร์ตัวเลข (ข้อ 7) ───
export const ROOT_SCORE: Record<number, number> = { 1: 1, 2: 1, 3: 0, 4: -2, 5: 1, 6: 2, 7: 0, 8: 1, 9: 3 };

export const DISCLAIMER = {
  th: "ฮวงจุ้ยเป็นความเชื่อและวัฒนธรรม คะแนนเป็นดัชนีตามตำราที่เลือก ไม่ใช่ข้อเท็จจริงทางวิทยาศาสตร์ ไม่รับประกันสุขภาพ ความร่ำรวย หรือผลลัพธ์ใด ๆ และไม่แทนการตรวจสอบทางวิศวกรรมหรือกฎหมาย",
  en: "Feng shui is a belief and cultural tradition. Scores are an index under the chosen school, not scientific fact, and guarantee no health, wealth or outcome. They do not replace engineering or legal inspection.",
} as const;
