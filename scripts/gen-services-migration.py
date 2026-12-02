#!/usr/bin/env python3
# สร้าง supabase/migrations/20261214000100_phase12_services.sql (เฟส 12-A/B/C) — ชื่อบริการอ่านจาก docs/NSPACE-PLAN.md ข้อ 32.2 โดยตรง
import json, pathlib, re
doc = pathlib.Path("docs/NSPACE-PLAN.md").read_text(encoding="utf-8")
sec = doc[doc.index("### 32.2"):doc.index("### 32.3")]
rows, grp = [], ""
for l in sec.splitlines():
    if not l.startswith("|") or l.startswith("|---") or l.startswith("| กลุ่ม"): continue
    c = [x.strip() for x in l.strip().strip("|").split("|")]
    if len(c) != 5: continue
    if c[0]: grp = c[0]
    rows.append((int(grp.split()[0]), c[1], c[2].replace("★ ", "").replace("★", "").strip(), c[3], int(c[4])))
assert len(rows) == 49

CODE = {"1.1":"inspect_property","1.2":"inspect_handover","1.3":"legal_dd","1.4":"proxy_visit","1.5":"repair_estimate","1.6":"appraisal","1.7":"land_survey","1.8":"flood_risk",
"2.1":"contract_review","2.2":"transfer_agent","2.3":"foreign_buyer_pack","2.4":"translation","2.5":"loan_referral","2.6":"insurance_referral","2.7":"tax_advice",
"3.1":"renovation","3.2":"interior_design","3.3":"landscape","3.4":"land_fill","3.5":"extension_build","3.6":"roof_waterproof","3.7":"paint_floor","3.8":"mep_upgrade","3.9":"solar","3.10":"ev_charger","3.11":"cctv_smart","3.12":"pool_build","3.13":"fence_gate","3.14":"demolition",
"4.1":"move_in_clean","4.2":"moving","4.3":"assembly","4.4":"move_in_concierge","4.5":"housewarming","4.6":"fengshui_adjust",
"5.1":"pool_care","5.2":"garden_care","5.3":"aircon_care","5.4":"pest_control","5.5":"housekeeping","5.6":"home_checkup","5.7":"vacant_watch","5.8":"handyman",
"6.1":"photo_drone","6.2":"staging","6.3":"presale_makeover","6.4":"rental_mgmt","6.5":"tenant_screening","6.6":"furnish_to_rent"}
EN = {"1.1":"Pre-purchase property inspection","1.2":"New home/condo handover inspection + follow-up fixes","1.3":"Legal due diligence on the property","1.4":"Site visit on your behalf","1.5":"Pre-purchase repair/renovation estimate","1.6":"Independent appraisal","1.7":"Land survey / boundary / soil test","1.8":"Flood and environment risk report",
"2.1":"Sale/lease contract drafting and review","2.2":"Transfer agent at the Land Office","2.3":"Foreign buyer package","2.4":"Certified translation (TH/EN/ZH)","2.5":"Home loan / refinance (referral)","2.6":"Home insurance (referral)","2.7":"Property tax advice",
"3.1":"Home / condo renovation","3.2":"Interior design + furnishing (design & build)","3.3":"Landscape design, build and garden decoration","3.4":"Land filling / grading (with permit steps)","3.5":"Extension / new build","3.6":"Roof / waterproofing / leak repair","3.7":"Painting / ceiling / flooring","3.8":"Electrical / plumbing upgrade","3.9":"Rooftop solar","3.10":"EV charger installation","3.11":"CCTV / smart home / security","3.12":"Swimming pool build / repair","3.13":"Fence / gate / carport / pavilion","3.14":"Demolition / debris removal",
"4.1":"Post-renovation / move-in deep clean","4.2":"Moving / packing / storage","4.3":"Furniture assembly / appliance / curtain installation","4.4":"Move-in concierge (utilities, address)","4.5":"Housewarming date + ceremony + spirit house","4.6":"Feng shui adjustment from your report",
"5.1":"Pool cleaning and care","5.2":"Garden care / lawn / pruning","5.3":"Air-con cleaning / maintenance","5.4":"Termite / pest control","5.5":"Housekeeping","5.6":"Annual home health check","5.7":"Vacant-home watch","5.8":"Urgent handyman",
"6.1":"Professional photo / drone / 360° tour / video","6.2":"Home staging","6.3":"Pre-sale makeover","6.4":"Rental property management","6.5":"Tenant screening","6.6":"Furnish-to-rent pack"}
FLOW = {"R":"report","R+แก้":"report","P":"project","S":"recurring","O":"once","L":"referral"}
ACTIVE = {"renovation", "landscape", "land_fill"}   # เฟส 12-A/B/C เปิดโฟลว์ "โปรเจกต์" 3 บริการ — ที่เหลือแสดง "เร็วๆ นี้"
LICENSE = {"inspect_property","inspect_handover","legal_dd","contract_review","transfer_agent","extension_build","mep_upgrade","solar","pest_control","land_survey","appraisal","tax_advice","pool_build","ev_charger"}
PHASES = {
 "renovation": [("สำรวจและเตรียมพื้นที่","Survey and site preparation",10),("รื้อถอน/งานโครงสร้างย่อย","Demolition / minor structure",20),("งานระบบไฟฟ้า-ประปา","Electrical and plumbing",15),("งานพื้น ผนัง และกันซึม","Flooring, walls and waterproofing",25),("งานสีและติดตั้ง","Painting and fittings",20),("ทำความสะอาดและส่งมอบ","Cleaning and handover",10)],
 "landscape": [("สำรวจและปรับระดับพื้นที่","Survey and levelling",15),("ระบบระบายน้ำ รดน้ำ และไฟสวน","Drainage, irrigation and lighting",20),("ปูพื้น ขอบ และโครงสร้างสวน","Paving, edging and garden structures",25),("ปลูกต้นไม้และจัดสวน","Planting and styling",30),("ทำความสะอาดและส่งมอบ","Cleaning and handover",10)],
 "land_fill": [("สำรวจและปักระดับ","Survey and level marking",10),("ขนดินและถม","Hauling and filling",45),("บดอัดและปรับระดับ","Compaction and grading",30),("ระบบระบายน้ำ","Drainage",10),("เก็บกวาดและส่งมอบ","Clean-up and handover",5)],
}
CHECK = {
 "renovation": [("ผนังและสี: ไม่มีรอยแตก คราบ รอยแปรง","Walls and paint: no cracks, stains or brush marks"),("พื้น/กระเบื้อง: เคาะแล้วไม่มีเสียงโพรง รอยต่อเรียบ","Floor / tiles: no hollow sound, joints even"),("ประตู-หน้าต่าง: เปิดปิดล็อกได้ ซีลกันน้ำครบ","Doors and windows: open, close and lock; seals complete"),("ไฟฟ้า: สวิตช์/ปลั๊กครบ ทดสอบเบรกเกอร์ ELCB และสายดิน","Electrical: switches and sockets complete; breaker, ELCB and earthing tested"),("ประปา: ไม่รั่วซึม แรงดันดี ท่อระบายน้ำไหลดี","Plumbing: no leaks, good pressure, drains flow"),("ห้องน้ำ: ทดสอบกันซึมขังน้ำ 24 ชั่วโมง","Bathroom: 24-hour waterproofing flood test"),("แอร์/เครื่องใช้ที่ติดตั้ง ใช้งานได้","Installed air-con and appliances work"),("งานเก็บรายละเอียดและซิลิโคนเรียบร้อย","Finishing details and silicone neat"),("ความสะอาดและเก็บเศษวัสดุ","Cleanliness and debris removed"),("ส่งมอบแบบ as-built ใบรับประกัน และคู่มือ","As-built drawings, warranty and manuals handed over")],
 "landscape": [("ระดับและความลาดเอียง ไม่มีน้ำขัง","Levels and slopes — no standing water"),("ต้นไม้ตรงตามแบบ ขนาด และสภาพ","Plants match the design in species, size and condition"),("ระบบรดน้ำทำงานครบทุกโซน","Irrigation works in every zone"),("ไฟสวน/ปั๊มทำงานปกติ","Garden lights and pumps work"),("วัสดุปูพื้นและขอบเรียบ แน่น","Paving and edging even and firm"),("ความสะอาดและเก็บเศษวัสดุ","Cleanliness and debris removed")],
 "land_fill": [("ระดับดินตามที่ตกลง (มีรูปไม้วัด/เลเซอร์)","Fill level as agreed (photo with staff gauge / laser)"),("ดินที่ใช้ตามสเปก ไม่ปนขยะ","Fill material to spec, no rubbish"),("บดอัดแน่น ไม่ทรุดตัว","Compacted firmly, no settlement"),("ระบายน้ำดี ไม่กระทบที่ดินข้างเคียง","Drainage good, neighbours not affected"),("เอกสารขออนุญาตครบ (ถ้าเข้าเกณฑ์)","Permit documents complete (if required)"),("เก็บกวาดพื้นที่เรียบร้อย","Site cleaned up")],
}
DESC = {
 "renovation": ("รีโนเวตบ้านหรือคอนโด: ทีมสำรวจหน้างาน ประเมินราคาแยกรายการ แล้วทำงานพร้อมรายงานรายวันและตรวจรับในระบบ","Renovate a house or condo: a team surveys, quotes line by line, then works with daily photo reports and in-app acceptance"),
 "landscape": ("ออกแบบและจัดสวน ปรับภูมิทัศน์ ระบบรดน้ำ ไฟสวน พร้อมติดตามงานรายวันและตรวจรับ","Garden design and landscaping, irrigation and lighting, with daily progress and acceptance"),
 "land_fill": ("ถมที่และปรับระดับ ระบายน้ำ — ตรวจขั้นตอนขออนุญาตถ้าเข้าเกณฑ์ พร้อมรายงานรายวัน","Land filling and grading with drainage — permit steps checked when required — plus daily reports"),
}
def q(s): return "'" + str(s).replace("'", "''") + "'"
def jq(o): return q(json.dumps(o, ensure_ascii=False)) + "::jsonb"

seed = []
for i, (g, num, name, ty, wave) in enumerate(rows):
    code = CODE[num]; flow = FLOW[ty]
    fee = 12 if flow == "project" else 15 if flow == "recurring" else 20
    warranty = 365 if code in ("renovation", "landscape") else 90
    ph = [{"th": a, "en": b, "weight": w} for a, b, w in PHASES.get(code, [])]
    ck = [{"th": a, "en": b} for a, b in CHECK.get(code, [])]
    d = DESC.get(code)
    seed.append(f"({q(code)},{g},{q(num)},{q(flow)},{wave},{'true' if code in ACTIVE else 'false'},{(i+1)*10},{q(name)},{q(EN[num])},{q(d[0]) if d else 'null'},{q(d[1]) if d else 'null'},{fee},{warranty},{'true' if code in LICENSE else 'false'},{jq(ph)},{jq(ck)})")

sql = pathlib.Path("scripts/services-schema.sql").read_text(encoding="utf-8")
sql = sql.replace("--#SEED#", "insert into public.service_types (code, group_no, num, flow, wave, active, sort, name_th, name_en, desc_th, desc_en, fee_pct, warranty_days, requires_license, phases, checklist) values\n" + ",\n".join(seed) + "\non conflict (code) do nothing;")
pathlib.Path("supabase/migrations/20261214000100_phase12_services.sql").write_text(sql, encoding="utf-8")
print("ok", len(seed))
