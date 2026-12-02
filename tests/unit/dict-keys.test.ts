import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { enListings, thListings } from "@/lib/i18n/dict-listings";
import { enP34, thP34 } from "@/lib/i18n/dict-p34";
import { enP78, thP78 } from "@/lib/i18n/dict-p78";
import { enP11, thP11 } from "@/lib/i18n/dict-p11";
import { enP12, thP12 } from "@/lib/i18n/dict-p12";

/** ไฟล์พจนานุกรมถูก spread ต่อกัน — คีย์ซ้ำข้ามไฟล์จะถูกเขียนทับแบบเงียบ ๆ (เคยทำให้ปุ่ม "ส่ง" ในแชตกลายเป็น "ลงนามและส่งให้ผู้เช่า") */
describe("dictionary parts do not collide", () => {
  const base = new Set([...readFileSync("src/lib/i18n/dict.ts", "utf8").split("export const en")[0].matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map((m) => m[1]));
  const vals: Record<string, [Record<string, string>, Record<string, string>]> = { listings: [thListings, enListings], p34: [thP34, enP34], p78: [thP78, enP78], p11: [thP11, enP11], p12: [thP12, enP12] };
  const parts: [string, Set<string>][] = [["dict.ts", base], ...Object.entries(vals).map(([n, [t]]) => [n, new Set(Object.keys(t))] as [string, Set<string>])];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    it(`${parts[i][0]} × ${parts[j][0]}`, () => {
      const shared = [...parts[i][1]].filter((k) => parts[j][1].has(k));
      // คีย์ซ้ำที่ค่าเหมือนกันทุกภาษาไม่เป็นอันตราย; ค่าต่างกัน = เขียนทับผิดความหมาย
      const clash = shared.filter((k) => {
        const a = vals[parts[i][0]], b = vals[parts[j][0]];
        return !a || !b || a[0][k] !== b[0][k] || a[1][k] !== b[1][k];
      });
      expect(clash).toEqual([]);
    });
  }
  it("the three keys that used to collide keep their own meaning", () => {
    expect(thP34.ct_send).toBe("ส่ง");
    expect(thP78.ctr_send).toContain("ลงนาม");
    expect(thP34.st_desc).toContain("ยอดเข้าชม");
    expect(thP78.sth_desc).toContain("สุขภาพ");
  });
});
