#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-p34.ts (เฟส 3–4) จากตารางสามช่อง (key, ไทย, English) — ไทยกับอังกฤษมาจากแหล่งเดียวกัน คีย์จึงตรงกันเสมอ
# ใช้: python3 scripts/dict-p34.py   (แก้ข้อความที่ไฟล์นี้ แล้วรันใหม่)
import json, pathlib

T = []
def add(key, th, en): T.append((key, th, en))
def many(rows):
    for r in rows: add(*r)

# ───────────── เฟส 3: ตัวแก้ไขประกาศ (ฮวงจุ้ย) ─────────────
many([
 ("fs_title","ข้อมูลฮวงจุ้ย (ไม่บังคับ)","Feng shui details (optional)"),
 ("fs_hint","กรอกเพิ่มเพื่อให้ Match Score แม่นขึ้น — ข้อมูลที่ไม่รู้ปล่อยว่างได้ ระบบจะลดความเชื่อมั่นของคะแนนแทน","Add more for a sharper Match Score — leave unknowns blank; the score's confidence just drops."),
 ("fs_compass_title","วัดทิศหน้าบ้านด้วยเข็มทิศมือถือ","Measure the facing direction with your phone compass"),
 ("fs_compass_how","ยืนที่ประตูหลัก หันหลังให้ตัวบ้าน แล้วหันหน้าออกไปทางที่บ้านหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก แล้วกดใช้ค่านี้","Stand at the main door with your back to the house, face the way the house faces, hold the phone flat and away from metal or magnets, then tap use."),
 ("fs_compass_start","เปิดเข็มทิศ","Start compass"),
 ("fs_compass_use","ใช้ค่านี้","Use this reading"),
 ("fs_compass_stop","หยุด","Stop"),
 ("fs_compass_denied","ไม่ได้รับอนุญาตให้ใช้เซนเซอร์ทิศทาง — กรอกองศาเองได้","Orientation sensor permission denied — you can type the degrees instead."),
 ("fs_compass_unsupported","อุปกรณ์นี้ไม่มีเข็มทิศ — กรอกองศาเองได้","This device has no compass — type the degrees instead."),
 ("fs_compass_reading","ทิศที่อ่านได้","Current reading"),
 ("fs_facing_source","วิธีได้ค่าทิศหน้า","How the facing was determined"),
 ("fs_near_boundary","ใกล้รอยต่อระหว่างภูเขา (±3°) — ควรวัดซ้ำหลายครั้ง","Close to a mountain boundary (±3°) — measure again a few times."),
 ("fs_facing_now","ทิศหน้า","Facing"),
 ("fs_sitting_now","ทิศนั่ง","Sitting"),
 ("fs_land_shape","รูปทรงที่ดิน","Plot shape"),
 ("fs_flags_title","สภาพแวดล้อมและการจัดวาง (ติ๊กเฉพาะที่ตรงกับทรัพย์จริง)","Surroundings & layout (tick only what is true)"),
 ("fs_flags_count","เลือกแล้ว","Selected"),
 ("fs_flag_remedied","แก้ไขแล้ว","Remedied"),
 ("fs_good","ข้อดี","Good"),
 ("fs_bad","ข้อควรระวัง","Caution"),
 ("fs_group_land","ที่ดิน","Land"),("fs_group_road","ถนน","Roads"),("fs_group_water","น้ำ","Water"),("fs_group_back","พนักพิงและด้านหน้า","Backing & front"),
 ("fs_group_nb","สิ่งรอบข้าง","Neighbourhood"),("fs_group_door","ทางเข้า/ประตู","Entrance"),("fs_group_int","ภายใน","Interior"),
 ("fs_src_door","ประตูหลัก","Main door"),("fs_src_balcony","ระเบียง","Balcony"),("fs_src_road","ตามถนน","Along the road"),("fs_src_user","ประมาณเอง","My estimate"),("fs_src_compass","เข็มทิศมือถือ","Phone compass"),
 ("fs_disclaimer","ฮวงจุ้ยเป็นความเชื่อและวัฒนธรรม คะแนนเป็นดัชนีตามตำราที่เลือก ไม่ใช่ข้อเท็จจริงทางวิทยาศาสตร์","Feng shui is a cultural belief; scores are an index under the chosen school, not scientific fact."),
])
for k, th, en in [
 ("square","สี่เหลี่ยมจัตุรัส","Square"),("rectangle","สี่เหลี่ยมผืนผ้า","Rectangle"),("rectangle_wide","ผืนผ้าหน้ากว้างตื้น","Wide shallow rectangle"),
 ("money_bag","ถุงเงิน (หน้าแคบหลังกว้าง)","Money bag (narrow front)"),("cut_tail","หางตัด (หน้ากว้างหลังแคบ)","Cut tail (wide front)"),("triangle","สามเหลี่ยม","Triangle"),
 ("l_shape","รูปตัว L","L-shape"),("irregular","ไม่สม่ำเสมอ","Irregular"),("flag","รูปธง","Flag"),("round_oval","กลม/รี","Round / oval")]:
    add(f"shape_{k}", th, en)


# ───────────── เฟส 3: หน้า /match + รายงาน ─────────────
many([
 ("match_title","Match Score ฮวงจุ้ย","Feng shui Match Score"),
 ("match_intro","ใส่วันเกิดของคุณและครอบครัว เพื่อดูว่าทรัพย์ไหนเข้ากับคุณ — คะแนนนี้เป็นความเชื่อตามตำรา แยกจากคะแนนความเหมาะสมในการอยู่อาศัยจริง","Add your birth date and your household to see which properties suit you — a belief-based score kept separate from the practical living score."),
 ("match_privacy_note","วันเกิดและข้อมูลครอบครัวเก็บแบบเข้ารหัส เห็นได้เฉพาะคุณ ไม่แสดงให้เจ้าของทรัพย์หรือนายหน้า และลบได้ทุกเมื่อ","Birth data and household details are stored encrypted, visible only to you, never shown to owners or agents, and deletable any time."),
 ("match_profile_title","โปรไฟล์ของฉัน","My profile"),
 ("match_birth","วันเกิด (ค.ศ.)","Birth date"),
 ("match_birth_time","เวลาเกิด (ไม่บังคับ)","Birth time (optional)"),
 ("match_gender","เพศตามตำรา","Gender (as used by the school)"),
 ("match_gender_male","ชาย","Male"),("match_gender_female","หญิง","Female"),
 ("match_purpose","จุดประสงค์","Purpose"),("match_purpose_live","อยู่เอง","To live in"),("match_purpose_invest","ลงทุน","Investment"),
 ("match_members","สมาชิกครอบครัว","Household members"),
 ("match_add_member","เพิ่มสมาชิก","Add member"),("match_remove","ลบ","Remove"),
 ("match_nickname","ชื่อเล่น","Nickname"),("match_relation","ความสัมพันธ์","Relation"),
 ("rel_spouse","คู่สมรส","Spouse"),("rel_child","บุตร","Child"),("rel_parent","บิดามารดา","Parent"),("rel_sibling","พี่น้อง","Sibling"),("rel_other","อื่น ๆ","Other"),
 ("match_consent","ฉันยินยอมให้ NSpace เก็บวันเกิดและข้อมูลครอบครัวแบบเข้ารหัสเพื่อคำนวณฮวงจุ้ย และถอนได้ทุกเมื่อ","I consent to NSpace storing my birth and household data, encrypted, for feng shui matching. I can withdraw at any time."),
 ("match_save","บันทึกโปรไฟล์","Save profile"),
 ("match_saved","บันทึกแล้ว","Saved"),
 ("match_delete","ลบโปรไฟล์และถอนความยินยอม","Delete profile & withdraw consent"),
 ("match_delete_confirm","ลบโปรไฟล์ถาวร? กู้คืนไม่ได้","Delete the profile permanently? This cannot be undone."),
 ("match_pii_off","ระบบยังไม่ได้ตั้งค่ากุญแจเข้ารหัส จึงยังบันทึกโปรไฟล์ไม่ได้","Encryption key is not configured yet, so profiles cannot be saved."),
 ("match_signin","เข้าสู่ระบบเพื่อตั้งโปรไฟล์","Sign in to set up your profile"),
 ("match_kua","เลขกัวของคุณ","Your Kua number"),
 ("match_group_east","กลุ่มตะวันออก","East group"),("match_group_west","กลุ่มตะวันตก","West group"),
 ("match_dirs_good","ทิศดีของคุณ","Your favourable directions"),("match_dirs_bad","ทิศที่ควรเลี่ยง","Directions to avoid"),
 ("match_lichun","เกิดช่วง 3–5 ก.พ. อาจคาบเกี่ยวลี่ชุน (ตรุษจีนสุริยคติ) — ผลอาจต่างตามเวลาเกิดจริง","Born around 3–5 Feb: the Lichun boundary may shift the result depending on the exact time."),
 ("el_wood","ไม้","Wood"),("el_fire","ไฟ","Fire"),("el_earth","ดิน","Earth"),("el_metal","ทอง","Metal"),("el_water","น้ำ","Water"),
 ("dir_N","เหนือ","North"),("dir_NE","ตะวันออกเฉียงเหนือ","North-east"),("dir_E","ตะวันออก","East"),("dir_SE","ตะวันออกเฉียงใต้","South-east"),
 ("dir_S","ใต้","South"),("dir_SW","ตะวันตกเฉียงใต้","South-west"),("dir_W","ตะวันตก","West"),("dir_NW","ตะวันตกเฉียงเหนือ","North-west"),
 ("mansion_sheng_qi","เซิงชี่ (ชีวิตชีวา)","Sheng Qi (vitality)"),("mansion_tian_yi","เทียนอี (สุขภาพ)","Tian Yi (health)"),("mansion_yan_nian","เหยียนเหนียน (ความสัมพันธ์)","Yan Nian (relationships)"),("mansion_fu_wei","ฝูเว่ย (มั่นคง)","Fu Wei (stability)"),
 ("mansion_huo_hai","ฮั่วไห่ (อุปสรรค)","Huo Hai (obstacles)"),("mansion_wu_gui","อู่กุ่ย (ขัดแย้ง)","Wu Gui (conflict)"),("mansion_liu_sha","ลิ่วซา (ภัยเล็ก)","Liu Sha (mishaps)"),("mansion_jue_ming","จวี๋หมิง (ร้ายแรง)","Jue Ming (severe)"),
 ("match_badge","ฮวงจุ้ย","Feng shui"),("match_badge_personal","เข้ากับคุณ","Your match"),
 ("asp_direction","ทิศ","Direction"),("asp_element","ธาตุ","Element"),("asp_location","ทำเล","Location"),("asp_interior","ภายใน","Interior"),
 ("match_confidence","ความเชื่อมั่นของคะแนน","Score confidence"),
 ("match_report_title","รายงานฮวงจุ้ย","Feng shui report"),
 ("match_report_link","ดูรายงานฮวงจุ้ย","View feng shui report"),
 ("match_strengths","จุดเด่น","Strengths"),("match_warnings","ข้อควรระวัง","Cautions"),("match_remedies","วิธีแก้เบื้องต้น","Suggested remedies"),
 ("match_chart","ผังดาวเหินประจำอาคาร","Flying-star chart"),("match_period","ยุคของอาคาร","Building period"),("match_annual","ดาวประจำปี","Annual star"),
 ("match_chart_base","ฐาน","Base"),("match_chart_mountain","ภูเขา","Mountain"),("match_chart_water","น้ำ","Water"),
 ("match_need_data","เจ้าของยังไม่ได้กรอกข้อมูลฮวงจุ้ยของทรัพย์นี้","The owner has not added feng shui details for this property."),
 ("match_cta_profile","ตั้งโปรไฟล์เพื่อดูคะแนนเฉพาะตัวคุณ","Set up your profile for a personal score"),
 ("match_generic_note","คะแนนทั่วไป (ยังไม่ใช้วันเกิดของคุณ)","General score (your birth data is not used)"),
 ("match_house_gua","กัวของบ้าน","House gua"),("match_house_sit","ทิศนั่ง","Sitting"),("match_house_face","ทิศหน้า","Facing"),
 ("match_door_star","ทิศประตูสำหรับคุณ","Door direction for you"),
 ("match_practical_note","คะแนนนี้เป็นความเชื่อ แยกจากคะแนนความเหมาะสมในการอยู่อาศัยจริง (ดูหน้าทรัพย์)","This is a belief-based score, kept separate from the practical living score on the listing page."),
 ("match_top_title","ทรัพย์ที่เข้ากับคุณ","Properties that suit you"),
 ("match_top_empty","ยังไม่มีทรัพย์ที่มีข้อมูลฮวงจุ้ยพอจะจัดอันดับ","No listings with enough feng shui data to rank yet."),
 ("match_see_all","ดูทั้งหมด","See all"),
 ("sort_match","เข้ากับฉันที่สุด","Best match for me"),
 ("min_match","คะแนนฮวงจุ้ยขั้นต่ำ","Minimum feng shui score"),
 ("cmp_feng_row","ฮวงจุ้ย","Feng shui"),
 ("err_pii_not_configured","ระบบยังไม่ได้ตั้งค่ากุญแจเข้ารหัส","Encryption key is not configured"),
 ("err_profile_invalid","ข้อมูลโปรไฟล์ไม่ถูกต้อง ตรวจวันเกิดและช่องที่กรอก","Invalid profile data. Check the birth dates and fields."),
])
for k, th, en in [("A+","ดีเยี่ยม","Excellent"),("A","ดีมาก","Very good"),("B","ดี","Good"),("C","ปานกลาง","Fair"),("D","ควรปรับแก้","Needs remedies"),("F","ไม่แนะนำ (หากไม่แก้)","Not recommended")]:
    add("grade_"+k.replace("+","plus"), th, en)


# ───────────── เฟส 3: แอดมินผู้ให้บริการฮวงจุ้ย ─────────────
many([
 ("navAdminFengShui","ฮวงจุ้ย (ผู้ให้บริการ)","Feng shui provider"),
 ("adm_fs_title","ผู้ให้บริการฮวงจุ้ย","Feng shui provider"),
 ("adm_fs_desc","เครื่องคำนวณในตัวทำงานเสมอ — เปิดผู้ให้บริการภายนอก (เช่นแอปดูดวงของเจ้าของ) เพื่อเทียบผลหรือใช้เป็นผลหลักในหน้ารายงาน ข้อมูลที่ส่งออกมีเฉพาะข้อมูลทรัพย์ ไม่มีวันเกิดหรือเลขที่บ้าน","The built-in engine always runs. Enable an external provider (e.g. the owner's fortune app) to compare or lead on the report page. Only property data is sent — never birth data or house numbers."),
 ("adm_fs_provider","ผู้ให้บริการ","Provider"),
 ("adm_fs_p_builtin","เครื่องในตัวเท่านั้น","Built-in only"),("adm_fs_p_roxyapi","RoxyAPI","RoxyAPI"),("adm_fs_p_generic","API ทั่วไป (feng-shui-result.v1)","Generic HTTP (feng-shui-result.v1)"),
 ("adm_fs_mode","โหมด","Mode"),("adm_fs_m_off","ปิด","Off"),("adm_fs_m_primary","ผลหลัก","Primary"),("adm_fs_m_compare","เทียบกับเครื่องในตัว","Compare with built-in"),
 ("adm_fs_endpoint","Endpoint (https เท่านั้น)","Endpoint (https only)"),
 ("adm_fs_key","API key","API key"),
 ("adm_fs_key_set","ตั้งค่าแล้ว (เก็บแบบเข้ารหัส ดูย้อนหลังไม่ได้)","Set (stored encrypted, cannot be viewed)"),
 ("adm_fs_key_none","ยังไม่ได้ตั้งค่า","Not set"),
 ("adm_fs_key_new","ใส่ key ใหม่ (เว้นว่างถ้าไม่เปลี่ยน)","New key (leave blank to keep)"),
 ("adm_fs_key_clear","ลบ key ที่เก็บไว้","Remove the stored key"),
 ("adm_fs_quota","โควตาต่อผู้ใช้ต่อวัน","Per-user daily quota"),
 ("adm_fs_cache","แคชผล (ชั่วโมง)","Cache (hours)"),
 ("adm_fs_save","บันทึก","Save"),
 ("adm_fs_test","ทดสอบเรียก","Test call"),
 ("adm_fs_test_ok","เรียกสำเร็จ ได้คะแนน","Call succeeded, score"),
 ("adm_fs_flag_off","หมายเหตุ: สวิตช์ “เรียกระบบฮวงจุ้ยภายนอก” ในหน้าฟีเจอร์ปิดอยู่ จึงยังไม่เรียกจริง","Note: the “external feng shui provider” flag is off, so no real calls are made."),
 ("adm_fs_pii_off","ยังไม่ได้ตั้งค่า PII_ENC_KEY บนเซิร์ฟเวอร์ — เก็บ API key และโปรไฟล์ผู้ซื้อไม่ได้","PII_ENC_KEY is not set on the server — API keys and buyer profiles cannot be stored."),
 ("adm_fs_external","ผลจากผู้ให้บริการภายนอก","External provider result"),
 ("adm_fs_external_cached","(จากแคช)","(cached)"),
 ("err_endpoint_invalid","Endpoint ต้องเป็น https ชื่อโดเมนสาธารณะ ไม่ใช่ IP/localhost/พอร์ต","Endpoint must be an https public domain — no IP, localhost or port."),
 ("err_provider_failed","เรียกผู้ให้บริการไม่สำเร็จ (หมดเวลา/ตอบผิดรูปแบบ/key ไม่ถูก)","The provider call failed (timeout, malformed response or bad key)."),
])
def ts_str(s): return json.dumps(s, ensure_ascii=False)
def emit(name, idx):
    lines = [f"export const {name} = {{"]
    for t in T: lines.append(f"  {t[0]}: {ts_str(t[idx])},")
    lines.append("} as const;")
    return "\n".join(lines)

seen=set()
for t in T:
    assert t[0] not in seen, "duplicate key "+t[0]
    seen.add(t[0])

out = "// สร้างอัตโนมัติจาก scripts/dict-p34.py — อย่าแก้ไฟล์นี้ตรง ๆ\n" + emit("thP34", 1) + "\n\n" + emit("enP34", 2) + "\n"
pathlib.Path("src/lib/i18n/dict-p34.ts").write_text(out, encoding="utf-8")
print(len(T), "keys")
