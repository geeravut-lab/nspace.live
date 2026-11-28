// 77 จังหวัด: key (ใช้เก็บในฐานข้อมูล) · ชื่อไทย · ชื่ออังกฤษ · พิกัดกลางโดยประมาณ (ไว้จัดกึ่งกลางแผนที่เท่านั้น)
export type Province = { key: string; th: string; en: string; lat: number; lng: number };

const RAW: [string, string, string, number, number][] = [
  ["bangkok", "กรุงเทพมหานคร", "Bangkok", 13.75, 100.5],
  ["krabi", "กระบี่", "Krabi", 8.09, 98.91],
  ["kanchanaburi", "กาญจนบุรี", "Kanchanaburi", 14.02, 99.53],
  ["kalasin", "กาฬสินธุ์", "Kalasin", 16.43, 103.51],
  ["kamphaeng_phet", "กำแพงเพชร", "Kamphaeng Phet", 16.48, 99.52],
  ["khon_kaen", "ขอนแก่น", "Khon Kaen", 16.44, 102.83],
  ["chanthaburi", "จันทบุรี", "Chanthaburi", 12.61, 102.1],
  ["chachoengsao", "ฉะเชิงเทรา", "Chachoengsao", 13.69, 101.07],
  ["chon_buri", "ชลบุรี", "Chon Buri", 13.36, 100.98],
  ["chai_nat", "ชัยนาท", "Chai Nat", 15.19, 100.13],
  ["chaiyaphum", "ชัยภูมิ", "Chaiyaphum", 15.81, 102.03],
  ["chumphon", "ชุมพร", "Chumphon", 10.49, 99.18],
  ["chiang_rai", "เชียงราย", "Chiang Rai", 19.91, 99.83],
  ["chiang_mai", "เชียงใหม่", "Chiang Mai", 18.79, 98.98],
  ["trang", "ตรัง", "Trang", 7.56, 99.61],
  ["trat", "ตราด", "Trat", 12.24, 102.52],
  ["tak", "ตาก", "Tak", 16.88, 99.13],
  ["nakhon_nayok", "นครนายก", "Nakhon Nayok", 14.21, 101.21],
  ["nakhon_pathom", "นครปฐม", "Nakhon Pathom", 13.82, 100.06],
  ["nakhon_phanom", "นครพนม", "Nakhon Phanom", 17.41, 104.78],
  ["nakhon_ratchasima", "นครราชสีมา", "Nakhon Ratchasima", 14.98, 102.1],
  ["nakhon_si_thammarat", "นครศรีธรรมราช", "Nakhon Si Thammarat", 8.43, 99.96],
  ["nakhon_sawan", "นครสวรรค์", "Nakhon Sawan", 15.7, 100.14],
  ["nonthaburi", "นนทบุรี", "Nonthaburi", 13.86, 100.51],
  ["narathiwat", "นราธิวาส", "Narathiwat", 6.43, 101.82],
  ["nan", "น่าน", "Nan", 18.78, 100.78],
  ["bueng_kan", "บึงกาฬ", "Bueng Kan", 18.36, 103.65],
  ["buriram", "บุรีรัมย์", "Buriram", 14.99, 103.1],
  ["pathum_thani", "ปทุมธานี", "Pathum Thani", 14.02, 100.53],
  ["prachuap_khiri_khan", "ประจวบคีรีขันธ์", "Prachuap Khiri Khan", 11.81, 99.8],
  ["prachin_buri", "ปราจีนบุรี", "Prachin Buri", 14.05, 101.37],
  ["pattani", "ปัตตานี", "Pattani", 6.87, 101.25],
  ["phra_nakhon_si_ayutthaya", "พระนครศรีอยุธยา", "Phra Nakhon Si Ayutthaya", 14.35, 100.57],
  ["phayao", "พะเยา", "Phayao", 19.17, 99.9],
  ["phang_nga", "พังงา", "Phang Nga", 8.45, 98.53],
  ["phatthalung", "พัทลุง", "Phatthalung", 7.62, 100.08],
  ["phichit", "พิจิตร", "Phichit", 16.44, 100.35],
  ["phitsanulok", "พิษณุโลก", "Phitsanulok", 16.82, 100.26],
  ["phetchaburi", "เพชรบุรี", "Phetchaburi", 13.11, 99.94],
  ["phetchabun", "เพชรบูรณ์", "Phetchabun", 16.42, 101.16],
  ["phrae", "แพร่", "Phrae", 18.14, 100.14],
  ["phuket", "ภูเก็ต", "Phuket", 7.88, 98.39],
  ["maha_sarakham", "มหาสารคาม", "Maha Sarakham", 16.18, 103.3],
  ["mukdahan", "มุกดาหาร", "Mukdahan", 16.54, 104.72],
  ["mae_hong_son", "แม่ฮ่องสอน", "Mae Hong Son", 19.3, 97.97],
  ["yasothon", "ยโสธร", "Yasothon", 15.79, 104.15],
  ["yala", "ยะลา", "Yala", 6.54, 101.28],
  ["roi_et", "ร้อยเอ็ด", "Roi Et", 16.05, 103.65],
  ["ranong", "ระนอง", "Ranong", 9.96, 98.64],
  ["rayong", "ระยอง", "Rayong", 12.68, 101.28],
  ["ratchaburi", "ราชบุรี", "Ratchaburi", 13.53, 99.81],
  ["lop_buri", "ลพบุรี", "Lop Buri", 14.8, 100.65],
  ["lampang", "ลำปาง", "Lampang", 18.29, 99.49],
  ["lamphun", "ลำพูน", "Lamphun", 18.58, 99.01],
  ["loei", "เลย", "Loei", 17.49, 101.72],
  ["si_sa_ket", "ศรีสะเกษ", "Si Sa Ket", 15.12, 104.32],
  ["sakon_nakhon", "สกลนคร", "Sakon Nakhon", 17.16, 104.15],
  ["songkhla", "สงขลา", "Songkhla", 7.2, 100.6],
  ["satun", "สตูล", "Satun", 6.62, 100.07],
  ["samut_prakan", "สมุทรปราการ", "Samut Prakan", 13.6, 100.6],
  ["samut_songkhram", "สมุทรสงคราม", "Samut Songkhram", 13.41, 100.0],
  ["samut_sakhon", "สมุทรสาคร", "Samut Sakhon", 13.55, 100.27],
  ["sa_kaeo", "สระแก้ว", "Sa Kaeo", 13.82, 102.07],
  ["saraburi", "สระบุรี", "Saraburi", 14.53, 100.91],
  ["sing_buri", "สิงห์บุรี", "Sing Buri", 14.89, 100.4],
  ["sukhothai", "สุโขทัย", "Sukhothai", 17.01, 99.82],
  ["suphan_buri", "สุพรรณบุรี", "Suphan Buri", 14.47, 100.12],
  ["surat_thani", "สุราษฎร์ธานี", "Surat Thani", 9.14, 99.33],
  ["surin", "สุรินทร์", "Surin", 14.88, 103.49],
  ["nong_khai", "หนองคาย", "Nong Khai", 17.88, 102.74],
  ["nong_bua_lamphu", "หนองบัวลำภู", "Nong Bua Lamphu", 17.2, 102.44],
  ["ang_thong", "อ่างทอง", "Ang Thong", 14.59, 100.45],
  ["amnat_charoen", "อำนาจเจริญ", "Amnat Charoen", 15.86, 104.63],
  ["udon_thani", "อุดรธานี", "Udon Thani", 17.41, 102.79],
  ["uttaradit", "อุตรดิตถ์", "Uttaradit", 17.62, 100.1],
  ["uthai_thani", "อุทัยธานี", "Uthai Thani", 15.38, 100.02],
  ["ubon_ratchathani", "อุบลราชธานี", "Ubon Ratchathani", 15.24, 104.85],
];

export const PROVINCES: readonly Province[] = RAW.map(([key, th, en, lat, lng]) => ({ key, th, en, lat, lng }));
const BY_KEY = new Map(PROVINCES.map((p) => [p.key, p]));

export function provinceByKey(key: string | null | undefined): Province | null {
  return key ? (BY_KEY.get(key) ?? null) : null;
}
export function isProvinceKey(v: unknown): v is string {
  return typeof v === "string" && BY_KEY.has(v);
}
export function provinceName(key: string | null | undefined, lang: "th" | "en"): string {
  const p = provinceByKey(key);
  return p ? p[lang] : "";
}
/** ประเทศไทยโดยรวม (ตรวจพิกัดที่รับได้) */
export const THAILAND_BOUNDS = { latMin: 5, latMax: 21, lngMin: 97, lngMax: 106 } as const;
export const THAILAND_CENTER = { lat: 13.0, lng: 101.0 } as const;
