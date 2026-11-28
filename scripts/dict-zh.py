#!/usr/bin/env python3
# รวมคำแปลจีนตัวย่อ (zh0..zh4.json ที่ได้จากการแปลเป็นชุด) → src/lib/i18n/dict-zh.ts
# ใช้: python3 scripts/dict-zh.py  — ข้อความที่ไม่อยู่ในไฟล์นี้จะใช้อังกฤษ (dictFor)
import json, pathlib, re
src = pathlib.Path("scripts/zh")
merged = {}
for f in sorted(src.glob("zh*.json")):
    merged.update(json.load(open(f, encoding="utf-8")))
bad = [k for k, v in merged.items() if not isinstance(v, str) or not v.strip()]
assert not bad, bad
out = "// สร้างอัตโนมัติจาก scripts/dict-zh.py (คำแปลใน scripts/zh/*.json) — ข้อความที่ยังไม่มีคำแปล = ใช้อังกฤษ\nexport const zhDict: Record<string, string> = " + json.dumps(merged, ensure_ascii=False, indent=1) + ";\n"
pathlib.Path("src/lib/i18n/dict-zh.ts").write_text(out, encoding="utf-8")
print(len(merged), "keys")
