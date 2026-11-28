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
 ("adm_fs_pii_off","ยังไม่ได้ตั้งกุญแจเข้ารหัสข้อมูลส่วนบุคคลบนเซิร์ฟเวอร์ — เก็บ API key และโปรไฟล์ผู้ซื้อไม่ได้","The personal-data encryption key is not set on the server — API keys and buyer profiles cannot be stored."),
 ("adm_fs_external","ผลจากผู้ให้บริการภายนอก","External provider result"),
 ("adm_fs_external_cached","(จากแคช)","(cached)"),
 ("err_endpoint_invalid","Endpoint ต้องเป็น https ชื่อโดเมนสาธารณะ ไม่ใช่ IP/localhost/พอร์ต","Endpoint must be an https public domain — no IP, localhost or port."),
 ("err_provider_failed","เรียกผู้ให้บริการไม่สำเร็จ (หมดเวลา/ตอบผิดรูปแบบ/key ไม่ถูก)","The provider call failed (timeout, malformed response or bad key)."),
])

# ───────────── เฟส 4: ความน่าเชื่อถือ ─────────────
many([
 ("nav_verify","ยืนยันตัวตนและเอกสาร","Verification"),("navAdminTrust","ตรวจเอกสารและรายงาน","Trust & reports"),("navAdminRates","อัตราภาษี/สินเชื่อ","Tax & loan rates"),
 ("navOwnerLeads","ลีดของฉัน","My leads"),("navOwnerStats","สถิติประกาศ","Listing stats"),("navOffers","ข้อเสนอราคาของฉัน","My offers"),
 ("vf_title","ยืนยันตัวตนและเอกสาร","Verification"),
 ("vf_desc","ยืนยันแล้วจะได้ป้ายความน่าเชื่อถือบนประกาศ — เอกสารเก็บในพื้นที่ส่วนตัว เห็นได้เฉพาะเจ้าหน้าที่ที่ตรวจ และทุกครั้งที่เปิดดูจะมีบันทึก","Verified users earn trust badges on listings. Documents live in private storage, visible only to the reviewing staff, and every view is logged."),
 ("vf_identity","ยืนยันตัวตน (บัตรประชาชน/พาสปอร์ต)","Identity (ID card / passport)"),
 ("vf_agent","ยืนยันนายหน้า (ใบอนุญาต/บัตรนายหน้า)","Agent (licence / agent card)"),
 ("vf_title_deed","ยืนยันโฉนด/เอกสารสิทธิ์ของประกาศ","Title deed of a listing"),
 ("vf_pick_listing","เลือกประกาศ","Choose a listing"),
 ("vf_ref","เลขอ้างอิง (เช่น เลขโฉนด/เลขที่ใบอนุญาต)","Reference no. (title deed / licence number)"),
 ("vf_upload","แนบเอกสาร (JPG/PNG/WebP/PDF ไม่เกิน 4 MB)","Attach documents (JPG/PNG/WebP/PDF, max 4 MB)"),
 ("vf_start","เริ่มยื่นคำขอ","Start a request"),
 ("vf_submit","ส่งให้เจ้าหน้าที่ตรวจ","Submit for review"),
 ("vf_remove_doc","ลบไฟล์","Remove file"),
 ("vf_status_draft","ฉบับร่าง","Draft"),("vf_status_pending","รอตรวจ","Pending review"),("vf_status_verified","ยืนยันแล้ว","Verified"),("vf_status_rejected","ไม่ผ่าน","Rejected"),
 ("vf_privacy","ไฟล์เก็บแบบส่วนตัว ไม่แสดงต่อสาธารณะ ใช้เพื่อการตรวจสอบเท่านั้น","Files are private and used for verification only."),
 ("vf_none","ยังไม่มีคำขอ","No requests yet"),
 ("vf_files","ไฟล์ที่แนบ","Attached files"),
 ("vf_reject_note","เหตุผลที่ไม่ผ่าน","Reason"),
 ("badge_identity","ยืนยันตัวตนแล้ว","Identity verified"),("badge_agent","นายหน้าที่ยืนยันแล้ว","Verified agent"),
 ("badge_title","ตรวจโฉนดแล้ว","Title deed checked"),("badge_fresh","ยืนยันประกาศเมื่อไม่เกิน 90 วัน","Listing confirmed within 90 days"),("badge_license","ใบอนุญาตเช่าระยะสั้นผ่านการตรวจ","Short-stay licence verified"),
 ("badge_none","ยังไม่มีป้ายยืนยัน — ตรวจสอบเอกสารด้วยตนเองก่อนโอนเงินทุกครั้ง","No verification badges yet — always verify documents yourself before paying."),
 ("official_warning","ระวังมิจฉาชีพ: อย่าโอนเงินก่อนตรวจโฉนดและเจอเจ้าของจริง ตรวจสอบกับกรมที่ดิน dol.go.th หรือโทร 02-141-5555","Beware of scams: never pay before checking the title deed and meeting the real owner. Verify with the Department of Lands at dol.go.th or call 02-141-5555."),
 ("official_warning_title","คำเตือนจากทางการ","Official warning"),
 ("trust_title","ความน่าเชื่อถือ","Trust"),
 ("adm_trust_title","ตรวจเอกสารและรายงาน","Documents & reports"),
 ("adm_trust_desc","คิวยืนยันตัวตน/นายหน้า/โฉนด และรายงานประกาศจากผู้ใช้ — ทุกการเปิดดูเอกสารมีบันทึก","Queues for identity, agent and title-deed checks plus listing reports. Every document view is logged."),
 ("adm_tab_verif","คำขอยืนยัน","Verifications"),("adm_tab_reports","รายงานประกาศ","Reports"),
 ("adm_open_doc","เปิดดูไฟล์","Open file"),("adm_decide_ok","ยืนยันว่าถูกต้อง","Mark verified"),("adm_decide_no","ไม่ผ่าน","Reject"),
 ("adm_report_action","ดำเนินการ (ถอดประกาศ)","Action (unpublish)"),("adm_report_dismiss","ยกเลิกรายงาน","Dismiss"),
 ("adm_nothing","ไม่มีรายการรอ","Nothing waiting"),("adm_submitted_at","ส่งเมื่อ","Submitted"),("adm_reason","เหตุผล","Reason"),
 ("adm_agent_admin_only","การยืนยันนายหน้าทำได้เฉพาะแอดมิน","Only admins can verify agents"),
])
# ───────────── เฟส 4: ติดต่อ / นัดชม / ข้อเสนอ / แชต ─────────────
many([
 ("ct_title","ติดต่อเจ้าของ","Contact the owner"),
 ("ct_signin","เข้าสู่ระบบเพื่อแชต นัดชม หรือเสนอราคา","Sign in to chat, book a viewing or make an offer"),
 ("ct_own","นี่คือประกาศของคุณ","This is your own listing"),
 ("ct_closed","ประกาศนี้ปิดรับการติดต่อแล้ว","This listing no longer accepts enquiries"),
 ("ct_tab_chat","แชต","Chat"),("ct_tab_view","นัดชม","Viewing"),("ct_tab_offer","เสนอราคา","Offer"),("ct_tab_report","แจ้งประกาศ","Report"),
 ("ct_message","ข้อความ","Message"),("ct_send","ส่ง","Send"),("ct_sent","ส่งแล้ว","Sent"),
 ("ct_view_kind","รูปแบบ","Format"),("ct_view_onsite","ดูที่ทรัพย์","On site"),("ct_view_video","วิดีโอคอล","Video call"),
 ("ct_view_when","วัน-เวลาที่สะดวก","Preferred date & time"),("ct_view_note","หมายเหตุ (ไม่บังคับ)","Note (optional)"),("ct_view_request","ขอนัดชม","Request viewing"),
 ("ct_offer_type","ประเภทข้อเสนอ","Offer type"),("ct_offer_amount","ราคาที่เสนอ (บาท)","Your price (THB)"),("ct_offer_submit","ส่งข้อเสนอ","Submit offer"),
 ("ct_offer_note","ข้อเสนอนี้ไม่ใช่การจองหรือสัญญา และยังไม่มีการรับชำระเงินผ่านระบบ","An offer is not a reservation or contract, and no payment is taken through the platform."),
 ("ct_report_reason","เหตุผล","Reason"),("ct_report_submit","ส่งรายงาน","Send report"),("ct_report_done","ขอบคุณ เจ้าหน้าที่จะตรวจสอบ","Thanks — our team will review."),
 ("rr_fraud","สงสัยหลอกลวง","Suspected fraud"),("rr_wrong_info","ข้อมูลไม่ตรงความจริง","Wrong information"),("rr_already_sold","ขาย/เช่าไปแล้ว","Already sold/rented"),("rr_duplicate","ประกาศซ้ำ","Duplicate"),("rr_inappropriate","เนื้อหาไม่เหมาะสม","Inappropriate"),("rr_other","อื่น ๆ","Other"),
 ("msg_title","ข้อความ","Messages"),("msg_empty","ยังไม่มีบทสนทนา เริ่มจากหน้าทรัพย์ที่สนใจ","No conversations yet — start from a listing you like."),
 ("msg_scam","ระวังมิจฉาชีพ: อย่าโอนเงินนอกระบบ อย่าให้รหัส OTP และตรวจโฉนดก่อนเสมอ — กรมที่ดิน 02-141-5555","Beware of scams: never pay off-platform, never share OTPs, and always check the title deed — Dept. of Lands 02-141-5555."),
 ("msg_placeholder","พิมพ์ข้อความ…","Type a message…"),("msg_flagged","ข้อความนี้มีลักษณะเสี่ยงมิจฉาชีพ ระวังก่อนทำตาม","This message looks risky — be careful before acting on it."),
 ("msg_you","คุณ","You"),("msg_other_buyer","ผู้สนใจ","Prospect"),("msg_other_owner","เจ้าของประกาศ","Listing owner"),("msg_back","กลับรายการ","Back to list"),
 ("vw_title","นัดชมของฉัน","My viewings"),("vw_as_buyer","ที่ฉันขอนัด","Requested by me"),("vw_as_owner","คำขอนัดชมประกาศของฉัน","Requests for my listings"),
 ("vw_empty","ยังไม่มีนัดชม","No viewings yet"),
 ("vw_status_requested","รอเจ้าของตอบ","Awaiting reply"),("vw_status_confirmed","ยืนยันแล้ว","Confirmed"),("vw_status_declined","ปฏิเสธ","Declined"),("vw_status_cancelled","ยกเลิก","Cancelled"),("vw_status_completed","เสร็จสิ้น","Completed"),("vw_status_no_show","ไม่มาตามนัด","No-show"),
 ("vw_confirm","ยืนยันนัด","Confirm"),("vw_decline","ปฏิเสธ","Decline"),("vw_cancel","ยกเลิกนัด","Cancel"),("vw_done","เสร็จสิ้น","Mark completed"),("vw_noshow","ไม่มา","No-show"),
 ("vw_video_url","ลิงก์วิดีโอคอล (https)","Video call link (https)"),("vw_join","เข้าร่วมวิดีโอคอล","Join video call"),
 ("vw_review","รีวิวทรัพย์","Review this property"),("vw_review_rating","คะแนน","Rating"),("vw_review_comment","ความเห็น (ไม่บังคับ)","Comment (optional)"),("vw_review_submit","ส่งรีวิว","Submit review"),("vw_review_done","รีวิวแล้ว","Reviewed"),
 ("vw_calendar","ปฏิทินนัดหมาย","Calendar"),("vw_upcoming","กำลังจะมาถึง","Upcoming"),
 ("rv_title","รีวิวจากผู้เข้าชมจริง","Reviews from real visitors"),("rv_none","ยังไม่มีรีวิว — รีวิวเขียนได้หลังนัดชมเสร็จสิ้นเท่านั้น","No reviews yet — only visitors who completed a viewing can review."),("rv_avg","คะแนนเฉลี่ย","Average"),
 ("of_title","ข้อเสนอราคาของฉัน","My offers"),("of_empty","ยังไม่มีข้อเสนอ","No offers yet"),
 ("of_status_submitted","รอเจ้าของตอบ","Awaiting reply"),("of_status_accepted","เจ้าของตอบรับ","Accepted"),("of_status_rejected","ปฏิเสธ","Rejected"),("of_status_countered","เจ้าของเสนอกลับ","Counter-offer"),("of_status_withdrawn","ถอนแล้ว","Withdrawn"),
 ("of_counter","ราคาที่เจ้าของเสนอกลับ","Owner's counter"),("of_accept_counter","ตกลงราคานี้","Accept this price"),("of_withdraw","ถอนข้อเสนอ","Withdraw"),
 ("of_accept","ตอบรับ","Accept"),("of_reject","ปฏิเสธ","Reject"),("of_counter_btn","เสนอกลับ","Counter"),("of_counter_amount","ราคาที่เสนอกลับ","Counter price"),
 ("nt_title","การแจ้งเตือน","Notifications"),("nt_empty","ไม่มีการแจ้งเตือน","No notifications"),("nt_mark_all","อ่านทั้งหมดแล้ว","Mark all read"),
 ("nt_chat_message","มีข้อความใหม่","New message"),("nt_viewing_requested","มีคำขอนัดชมใหม่","New viewing request"),("nt_viewing_confirmed","เจ้าของยืนยันนัดชมแล้ว","Viewing confirmed"),("nt_viewing_declined","เจ้าของปฏิเสธนัดชม","Viewing declined"),("nt_viewing_cancelled","นัดชมถูกยกเลิก","Viewing cancelled"),
 ("nt_offer_received","มีข้อเสนอราคาใหม่","New price offer"),("nt_offer_accepted","ข้อเสนอราคาได้รับการตอบรับ","Offer accepted"),("nt_offer_rejected","ข้อเสนอราคาถูกปฏิเสธ","Offer rejected"),("nt_offer_countered","เจ้าของเสนอราคากลับ","Counter-offer received"),("nt_offer_withdrawn","ผู้ซื้อถอนข้อเสนอ","Offer withdrawn"),
 ("nt_review_invite","นัดชมเสร็จสิ้นแล้ว — เขียนรีวิวได้","Viewing done — you can leave a review"),("nt_review_received","มีรีวิวใหม่","New review"),
 ("nt_verification_verified","การยืนยันของคุณผ่านแล้ว","Your verification was approved"),("nt_verification_rejected","การยืนยันของคุณไม่ผ่าน","Your verification was rejected"),("nt_report_resolved","รายงานของคุณได้รับการตรวจแล้ว","Your report has been reviewed"),
 ("ld_title","ลีดของฉัน","My leads"),("ld_desc","ผู้สนใจจากแชต นัดชม และข้อเสนอราคา แยกตามขั้น","Prospects from chat, viewings and offers by stage"),
 ("ld_stage_new","ใหม่","New"),("ld_stage_contacted","ติดต่อแล้ว","Contacted"),("ld_stage_viewing","นัดชม","Viewing"),("ld_stage_offer","เสนอราคา","Offer"),("ld_stage_won","สำเร็จ","Won"),("ld_stage_lost","ไม่สำเร็จ","Lost"),
 ("ld_empty","ยังไม่มีลีด","No leads yet"),("ld_note","บันทึกส่วนตัว","Private note"),("ld_save","บันทึก","Save"),("ld_open_chat","เปิดแชต","Open chat"),("ld_buyer","ผู้สนใจ","Prospect"),
 ("st_title","สถิติประกาศ","Listing stats"),("st_desc","ยอดเข้าชม รายการโปรด และลีดของแต่ละประกาศ","Views, favourites and leads for each listing"),
 ("st_views7","เข้าชม 7 วัน","Views (7d)"),("st_views30","เข้าชม 30 วัน","Views (30d)"),("st_favs","รายการโปรด","Favourites"),("st_leads","ลีด","Leads"),("st_viewings","นัดชม","Viewings"),("st_offers","ข้อเสนอ","Offers"),("st_none","ยังไม่มีประกาศ","No listings yet"),
])
# ───────────── เฟส 4: เครื่องคำนวณ + Practical Living Score ─────────────
many([
 ("calc_title","เครื่องคำนวณ","Calculators"),("calc_desc","ประมาณการเท่านั้น ไม่ใช่คำแนะนำทางภาษีหรือกฎหมาย — ตรวจกับสำนักงานที่ดินและสถาบันการเงินก่อนตัดสินใจ","Estimates only — not tax or legal advice. Check with the Land Office and your lender before deciding."),
 ("calc_tab_mortgage","สินเชื่อ","Mortgage"),("calc_tab_transfer","ค่าโอน/ภาษี","Transfer & tax"),("calc_tab_yield","ผลตอบแทนเช่า","Rental yield"),("calc_tab_rvb","เช่า vs ซื้อ","Rent vs buy"),
 ("calc_price","ราคา (บาท)","Price (THB)"),("calc_down_pct","เงินดาวน์ (%)","Down payment (%)"),("calc_rate","ดอกเบี้ย (% ต่อปี)","Interest (% p.a.)"),("calc_years","ระยะเวลา (ปี)","Term (years)"),
 ("calc_monthly","ผ่อนต่อเดือน","Monthly payment"),("calc_loan","วงเงินกู้","Loan amount"),("calc_down","เงินดาวน์","Down payment"),("calc_total_interest","ดอกเบี้ยรวม","Total interest"),("calc_total_paid","ยอดผ่อนรวม","Total paid"),
 ("calc_appraised","ราคาประเมิน (บาท)","Appraised value (THB)"),("calc_years_held","ถือครองมาแล้ว (ปี)","Years held"),("calc_household","มีชื่อในทะเบียนบ้านครบ 1 ปีขึ้นไป","Registered in household for 1+ year"),
 ("calc_fee","ค่าธรรมเนียมการโอน","Transfer fee"),("calc_sbt","ภาษีธุรกิจเฉพาะ","Specific business tax"),("calc_stamp","อากรแสตมป์","Stamp duty"),("calc_wht","ภาษีเงินได้หัก ณ ที่จ่าย","Withholding income tax"),("calc_mfee","ค่าจดจำนอง","Mortgage registration"),
 ("calc_seller_side","ฝั่งผู้ขายมักเป็นผู้จ่าย (ตามตกลง)","Usually paid by the seller (by agreement)"),("calc_total","รวมโดยประมาณ","Estimated total"),("calc_loan_for_fee","วงเงินกู้ (ถ้ามี)","Loan (if any)"),
 ("calc_rent","ค่าเช่าต่อเดือน (บาท)","Monthly rent (THB)"),("calc_vacancy","ว่างเฉลี่ย (%)","Vacancy (%)"),("calc_costs","ค่าใช้จ่ายต่อปี (บาท)","Annual costs (THB)"),("calc_purchase_costs","ค่าโอนและค่าใช้จ่ายตอนซื้อ (บาท)","Purchase costs (THB)"),
 ("calc_gross_yield","ผลตอบแทนขั้นต้น","Gross yield"),("calc_net_yield","ผลตอบแทนสุทธิ","Net yield"),("calc_payback","คืนทุนใน (ปี)","Payback (years)"),
 ("calc_rent_growth","ค่าเช่าขึ้นปีละ (%)","Rent growth (% / yr)"),("calc_appreciation","ราคาทรัพย์ขึ้นปีละ (%)","Appreciation (% / yr)"),("calc_invest","ผลตอบแทนเงินลงทุนอื่น (%)","Alternative return (%)"),("calc_maint","ค่าดูแลต่อปี (% ของราคา)","Upkeep (% of price / yr)"),("calc_closing","ค่าใช้จ่ายตอนซื้อ (%)","Closing costs (%)"),("calc_horizon","มองไปข้างหน้า (ปี)","Horizon (years)"),
 ("calc_breakeven","ซื้อเริ่มคุ้มกว่าเช่าในปีที่","Buying becomes cheaper in year"),("calc_no_breakeven","ในช่วงนี้เช่าคุ้มกว่า","Renting is cheaper over this horizon"),("calc_buy_net","ต้นทุนสุทธิ (ซื้อ)","Net cost (buy)"),("calc_rent_net","ต้นทุนสุทธิ (เช่า)","Net cost (rent)"),
 ("calc_rates_note","อัตราที่ใช้ แอดมินแก้ได้ตามกฎหมายที่เปลี่ยน","Rates used — admin-editable when the rules change"),("calc_year","ปีที่","Year"),
 ("adm_rates_title","อัตราภาษีและสินเชื่อ","Tax & loan rates"),("adm_rates_desc","ตัวเลขที่ตัวคำนวณใช้ — แก้เมื่อกฎหมายเปลี่ยน","Numbers used by the calculators — edit when rules change"),
 ("rate_transfer_fee_pct","ค่าธรรมเนียมโอน (%)","Transfer fee (%)"),("rate_mortgage_fee_pct","ค่าจดจำนอง (%)","Mortgage fee (%)"),("rate_mortgage_fee_cap","เพดานค่าจดจำนอง (บาท)","Mortgage fee cap (THB)"),("rate_stamp_pct","อากรแสตมป์ (%)","Stamp duty (%)"),
 ("rate_sbt_pct","ภาษีธุรกิจเฉพาะ (%)","Specific business tax (%)"),("rate_sbt_years","ถือครองไม่ถึง (ปี) จึงเสียภาษีธุรกิจเฉพาะ","Held under (years) → specific business tax"),("rate_default_interest_pct","ดอกเบี้ยตั้งต้น (%)","Default interest (%)"),("rate_default_ltv_pct","วงเงินกู้ต่อราคา LTV ตั้งต้น (%)","Default LTV (%)"),
 ("err_rates_invalid","ค่าอัตราไม่ถูกต้องหรืออยู่นอกช่วงที่อนุญาต","A rate is invalid or out of range"),
 ("pls_title","คะแนนความเหมาะสมในการอยู่อาศัยจริง","Practical living score"),
 ("pls_desc","คำนวณจากข้อมูลจริง (แผนที่ OpenStreetMap + ข้อมูลที่เจ้าของระบุ) — แยกจากคะแนนฮวงจุ้ย","Based on facts (OpenStreetMap + owner-provided data) — separate from the feng shui score"),
 ("pls_travel","การเดินทาง","Getting around"),("pls_amenities","สิ่งอำนวยความสะดวก","Amenities"),("pls_flood","น้ำท่วม","Flooding"),("pls_noise","เสียงรบกวน","Noise"),("pls_condition","สภาพทรัพย์","Condition"),("pls_burden","ภาระผ่อน","Payment burden"),
 ("pls_transit","สถานีรถไฟฟ้า/ขนส่ง","Transit"),("pls_school","โรงเรียน","School"),("pls_hospital","โรงพยาบาล/คลินิก","Hospital / clinic"),("pls_market","ตลาด/ซูเปอร์ฯ","Shops & markets"),("pls_park","สวนสาธารณะ","Park"),
 ("pls_nearest","ใกล้สุด","nearest"),("pls_unknown","ไม่มีข้อมูล","No data"),("pls_known","ข้อมูลที่ใช้คำนวณ","Factors used"),
 ("pls_source","ที่มา: OpenStreetMap contributors (ODbL) · ข้อมูลจากเจ้าของ","Source: OpenStreetMap contributors (ODbL) · owner-provided"),
 ("pls_payment_hint","ใส่รายได้ต่อเดือนของคุณเพื่อดูภาระผ่อน","Enter your monthly income to see the payment burden"),("pls_income","รายได้ต่อเดือน (บาท)","Monthly income (THB)"),("pls_burden_calc","คำนวณภาระผ่อน (ซื้อ ดาวน์ 10% / 30 ปี)","Payment burden (10% down / 30 yrs)"),
 ("f_flood","ความเสี่ยงน้ำท่วม","Flood risk"),("f_noise","ระดับเสียงรบกวน","Noise level"),("f_condition","สภาพอาคาร","Building condition"),("f_fee","ค่าส่วนกลางต่อเดือน (บาท)","Monthly common fee (THB)"),
 ("flood_none","ไม่เคยท่วม","Never flooded"),("flood_minor","ท่วมเล็กน้อย","Minor"),("flood_major","ท่วมหนัก","Major"),("flood_unknown","ไม่ทราบ","Unknown"),
 ("noise_quiet","เงียบ","Quiet"),("noise_moderate","ปานกลาง","Moderate"),("noise_loud","ดัง","Loud"),
 ("cond_new","ใหม่","New"),("cond_good","ดี","Good"),("cond_fair","พอใช้","Fair"),("cond_needs_repair","ต้องซ่อม","Needs repair"),
 ("ld_see_leads","ดูลีดของฉัน","See my leads"),
])


# ───────────── ผู้ให้บริการข้อมูลสถานที่ (OSM/Geoapify) ─────────────
many([
 ("navAdminPlaces","ข้อมูลสถานที่รอบทรัพย์","Places data"),
 ("adm_pl_title","ข้อมูลสถานที่รอบทรัพย์","Places data provider"),
 ("adm_pl_desc","ใช้คำนวณการเดินทาง/สิ่งอำนวยความสะดวกของ Practical Living Score — Overpass สาธารณะไม่มี SLA และมักตอบ 429/หมดเวลาจาก cloud แนะนำ Geoapify (มีแพ็กเกจฟรี/เสียเงินพร้อม SLA) ใส่ API key ที่นี่","Feeds the transit/amenities part of the Practical Living Score. Public Overpass has no SLA and often rate-limits cloud hosts; Geoapify (free & paid tiers with SLA) is recommended — paste its API key here."),
 ("adm_pl_provider","ผู้ให้บริการ","Provider"),("adm_pl_overpass","Overpass สาธารณะ (ไม่มี SLA)","Public Overpass (no SLA)"),("adm_pl_geoapify","Geoapify (แนะนำ)","Geoapify (recommended)"),
 ("adm_pl_test","ทดสอบ (กรุงเทพฯ ใจกลางเมือง)","Test (central Bangkok)"),
 ("adm_pl_test_ok","ได้ข้อมูลจาก","Got data from"),("adm_pl_test_none","ผู้ให้บริการไม่ตอบ — ตรวจ key/โควตา/เครือข่าย","The provider did not answer — check key, quota or network"),
 ("adm_pl_clear_cache","ล้างแคชข้อมูลรอบที่ตั้งทั้งหมด (ดึงใหม่ตามผู้ให้บริการปัจจุบัน)","Clear all surroundings caches (refetch with the current provider)"),
 ("adm_pl_cleared","ล้างแคชแล้ว","Cache cleared"),
])


# ───────────── เฟส 5: แจ้งเตือน/LINE/กฎอัตโนมัติ ─────────────
many([
 ("nt_viewing_reminder","เตือน: ใกล้ถึงเวลานัดชม","Reminder: your viewing is coming up"),("nt_listing_freshness","ยืนยันว่าประกาศของคุณยังว่างอยู่","Please confirm your listing is still available"),
 ("nt_listing_expired","ประกาศของคุณหมดอายุ (ไม่ได้ยืนยันนาน)","Your listing expired (not confirmed for a long time)"),("nt_lead_stale","มีลีดที่ยังไม่ได้ติดตาม","A lead needs follow-up"),
 ("nt_new_listing_match","มีทรัพย์ใหม่ที่ตรงกับความต้องการของคุณ","A new property matches your wish"),("nt_price_drop","ทรัพย์ที่คุณบันทึกไว้ลดราคา","A saved property dropped in price"),
 ("nt_reverse_offer","ผู้ขายเสนอทรัพย์ที่ตรงกับคุณ","A seller suggests a property for you"),
 ("nt_row_listing","ทรัพย์","Property"),("nt_open_app","เปิดแอปเพื่อดูรายละเอียด","Open the app for details"),("nt_open_label","เปิดแอป","Open app"),
])

many([
 ("line_help","ส่งรหัส 8 ตัวที่ได้จากหน้าบัญชี NSpace เพื่อผูก LINE นี้กับบัญชีของคุณ","Send the 8-character code from your NSpace account page to link this LINE with your account."),
 ("line_bound","เชื่อมต่อ LINE เรียบร้อยแล้ว ต่อไปนี้คุณจะได้รับการแจ้งเตือนที่นี่","LINE is now connected. You will receive notifications here."),
 ("line_bad_code","รหัสไม่ถูกต้องหรือหมดอายุ — ขอรหัสใหม่ที่หน้าบัญชี","The code is invalid or expired — request a new one on your account page."),
 ("line_taken","บัญชี LINE นี้ผูกกับผู้ใช้อื่นอยู่แล้ว — ให้ยกเลิกการเชื่อมต่อที่บัญชีนั้นก่อน","This LINE account is already linked to another user — unlink it there first."),
])

many([
 ("navAdminLine","LINE และโควตา","LINE & quota"),("navAdminRules","กฎอัตโนมัติ","Automation rules"),("navAccountLine","แจ้งเตือนผ่าน LINE","LINE notifications"),("navOwnerReverse","เสนอทรัพย์ให้ผู้ซื้อ","Suggest to buyers"),
 ("al_title","แจ้งเตือนผ่าน LINE","LINE notifications"),("al_desc","เชื่อมต่อ LINE เพื่อรับแจ้งเตือนนอกแอป — ผูกด้วยรหัสครั้งเดียวที่ส่งเข้า LINE Official Account ของเรา","Connect LINE to get notifications outside the app — link with a one-time code sent to our LINE Official Account."),
 ("al_unavailable","ยังไม่เปิดใช้การแจ้งเตือนผ่าน LINE (แอดมินยังตั้งค่าไม่ครบ)","LINE notifications are not enabled yet (admin setup incomplete)."),
 ("al_start","เริ่มเชื่อมต่อ LINE","Connect LINE"),("al_new_code","ขอรหัสใหม่","New code"),("al_disconnect","ยกเลิกการเชื่อมต่อ","Disconnect"),
 ("al_status_active","เชื่อมต่อแล้ว ✓","Connected ✓"),("al_status_pending","รอรหัสจากคุณ","Waiting for your code"),("al_status_stopped","หยุดส่ง","Stopped"),("al_status_none","ยังไม่เชื่อมต่อ","Not connected"),
 ("al_step1","1. เพิ่มเพื่อน LINE Official Account","1. Add our LINE Official Account as a friend"),("al_step2","2. ส่งรหัสนี้ในแชต (หมดอายุใน 30 นาที)","2. Send this code in the chat (expires in 30 minutes)"),("al_step3","3. รอสักครู่ หน้านี้จะอัปเดตเอง","3. Wait a moment — this page updates by itself"),
 ("al_open_oa","เปิด LINE Official Account","Open the LINE Official Account"),("al_code_once","รหัสนี้แสดงครั้งเดียว — ถ้าหายให้ขอรหัสใหม่","This code is shown once — request a new one if lost."),("al_stopped_why","หยุดส่งเพราะ","Stopped because"),
 ("al_prefs","ข้อความที่อยากรับทาง LINE","What to receive on LINE"),("al_pref_tx","ข้อความบริการ (นัดชม ข้อเสนอราคา ผลการยืนยัน ข้อความใหม่)","Service messages (viewings, offers, verification results, new chats)"),("al_pref_rem","เตือน/แนะนำ (เตือนนัด ทรัพย์ใหม่ที่ตรงใจ ราคาลด ลีดค้าง)","Reminders & suggestions (viewing reminders, matching listings, price drops, stale leads)"),
 ("al_privacy","ข้อความที่ส่งออกนอกแอปมีแค่หัวข้อกับชื่อทรัพย์ — ไม่มีข้อมูลส่วนตัวหรือเอกสาร","Messages sent outside the app carry only a headline and the property name — never personal data or documents."),
 ("adm_line_title","LINE และโควตา","LINE & quota"),("adm_line_desc","ข้อมูลรับรองของ LINE Official Account (Messaging API) เก็บแบบเข้ารหัส — ตั้ง Webhook URL ที่ LINE Developers แล้วเปิด Use webhook","LINE Official Account (Messaging API) credentials are stored encrypted — set the Webhook URL in LINE Developers and enable Use webhook."),
 ("adm_line_webhook","Webhook URL","Webhook URL"),("adm_line_enabled","เปิดใช้การแจ้งเตือนผ่าน LINE","Enable LINE notifications"),("adm_line_basic","Basic ID (เช่น @nspace)","Basic ID (e.g. @nspace)"),
 ("adm_line_secret","Channel secret","Channel secret"),("adm_line_token","Channel access token (long-lived)","Channel access token (long-lived)"),
 ("adm_line_cap","เพดานข้อความต่อเดือน","Monthly message cap"),("adm_line_reserve","ส่วนสำรองสำหรับข้อความด่วน","Reserve for urgent messages"),("adm_line_used","เดือนนี้ส่งแล้ว","Sent this month"),
 ("adm_line_halted","หยุดส่งอยู่ (token ถูกปฏิเสธ) จนถึง","Sending halted (token rejected) until"),("adm_line_resume","ส่งต่อ (หลังแก้ token แล้ว)","Resume (after fixing the token)"),
 ("adm_line_test","ส่งการ์ดทดสอบถึง LINE ของฉัน","Send a test card to my LINE"),("adm_line_test_title","ทดสอบการแจ้งเตือน","Notification test"),("adm_line_test_body","การ์ดนี้ส่งจากหน้าแอดมิน","This card was sent from the admin page"),
 ("adm_line_queue","คิวตอนนี้","Queue now"),("adm_line_queued","รอส่ง","queued"),("adm_line_failed","ล้มเหลว","failed"),
 ("err_line_basic","Basic ID ไม่ถูกต้อง","Invalid Basic ID"),("err_line_limits","เพดานต้องเป็นจำนวนเต็ม และส่วนสำรองต้องไม่เกินเพดาน","Cap must be a whole number and the reserve cannot exceed it"),
 ("err_line_admin_not_linked","บัญชีแอดมินของคุณยังไม่ได้ผูก LINE","Your admin account is not linked to LINE yet"),("err_channel_unavailable","ยังไม่เปิดใช้ช่องทางนี้","This channel is not available yet"),("err_not_found","ไม่พบรายการ","Not found"),
 ("adm_rules_title","กฎอัตโนมัติ","Automation rules"),("adm_rules_desc","งานที่ระบบทำตามเวลาเอง (tick ทุก 10 นาที) — ปรับได้เฉพาะสวิตช์และตัวเลข เงื่อนไขอยู่ในโค้ดที่ผ่านการทดสอบ","Jobs the system runs on a schedule (tick every 10 minutes) — only switches and numbers are editable; the conditions live in tested code."),
 ("adm_rules_enabled","เปิดใช้","Enabled"),("adm_rules_last","รอบล่าสุด","Last run"),("adm_rules_count","ทำไป","handled"),("adm_rules_never","ยังไม่เคยรัน","never run"),("adm_rules_run_now","รันรอบนี้เดี๋ยวนี้","Run a tick now"),("adm_rules_recent","รอบล่าสุดของระบบ","Latest ticks"),("adm_rules_off","ปิดอยู่","off"),("adm_rules_stopped","หยุดก่อนเพราะเกินเวลา","stopped early (over budget)"),
 ("err_rule_param","ตัวเลขต้องเป็นจำนวนเต็ม 0–10,000","Numbers must be whole numbers 0–10,000"),
 ("rule_listing_freshness","ความสดของประกาศ","Listing freshness"),("rule_viewing_reminder","เตือนนัดชม","Viewing reminders"),("rule_new_listing_match","ทรัพย์ใหม่ตรงความต้องการ","New listings matching wishes"),("rule_price_drop","ราคาลด","Price drops"),("rule_lead_stale","ลีดค้าง","Stale leads"),("rule_queue_expire","หมดอายุข้อความที่ค้างคิว","Expire stale queue"),("rule_cleanup_old","ล้างข้อมูลเก่า","Clean up old data"),
 ("rp_remind_days","เตือนเมื่อไม่ได้ยืนยันเกิน (วัน)","Remind after (days)"),("rp_expire_days","หมดอายุเมื่อไม่ได้ยืนยันเกิน (วัน)","Expire after (days)"),("rp_hours_before","เตือนล่วงหน้า (ชั่วโมง)","Hours before"),("rp_max_per_user","ไม่เกินกี่ชิ้นต่อคนต่อรอบ","Max per user per run"),("rp_lookback_hours","ย้อนดู (ชั่วโมง)","Look back (hours)"),("rp_min_pct","ลดอย่างน้อย (%)","Minimum drop (%)"),("rp_days","กี่วัน","Days"),("rp_hours","กี่ชั่วโมง","Hours"),
])

many([
 ("rm_title","Reverse Matching — ให้ผู้ขายเสนอทรัพย์ให้ฉัน","Reverse Matching — let sellers suggest properties"),
 ("rm_desc","เปิดแล้วเจ้าของที่มีทรัพย์ตรงเงื่อนไขของคุณจะส่งข้อเสนอถึงคุณได้ — เจ้าของไม่เห็นตัวตนหรือข้อมูลส่วนตัวของคุณ และคุณปิด/บล็อกได้ทุกเมื่อ","When on, owners with a property matching your wish can suggest it to you — they never see who you are, and you can dismiss or block any time."),
 ("rm_enable","เปิดรับข้อเสนอ","Accept suggestions"),("rm_consent","ฉันยินยอมให้ระบบจับคู่ความต้องการนี้กับทรัพย์ใหม่และส่งแจ้งเตือนให้ฉัน","I consent to my wish being matched against new properties and to being notified."),
 ("rm_mode","ประเภทข้อเสนอ","Looking to"),("rm_mode_buy","ซื้อ","Buy"),("rm_mode_rent","เช่า","Rent"),
 ("rm_provinces","จังหวัด (เลือกได้หลายจังหวัด)","Provinces (multiple)"),("rm_types","ประเภททรัพย์ (เว้นว่าง = ทุกประเภท)","Property types (empty = any)"),
 ("rm_max_price","งบสูงสุด (บาท)","Max budget (THB)"),("rm_min_beds","ห้องนอนอย่างน้อย","Minimum bedrooms"),("rm_min_match","คะแนนฮวงจุ้ยขั้นต่ำ (ต้องมีโปรไฟล์ด้านบน)","Minimum feng shui score (needs the profile above)"),
 ("rm_save","บันทึกความต้องการ","Save wish"),("rm_delete","ลบความต้องการ","Delete wish"),
 ("rm_inbox","ข้อเสนอที่ได้รับจากเจ้าของ","Suggestions you received"),("rm_inbox_empty","ยังไม่มีข้อเสนอ","No suggestions yet"),("rm_dismiss","ซ่อน","Dismiss"),("rm_block","ไม่รับจากเจ้าของคนนี้อีก","Block this owner"),("rm_view","ดูทรัพย์","View property"),
 ("rm_owner_title","เสนอทรัพย์ให้ผู้ซื้อที่ตรงใจ","Suggest to matching buyers"),("rm_owner_desc","ส่งทรัพย์ที่เผยแพร่แล้วของคุณให้ผู้ซื้อที่เปิดรับข้อเสนอและมีเงื่อนไขตรงกัน","Send your published properties to buyers who opted in and whose wish matches."),
 ("rm_privacy_owner","คุณจะเห็นแค่จำนวนผู้ซื้อที่ตรง ไม่เห็นตัวตน — ผู้ซื้อเป็นฝ่ายเลือกติดต่อกลับ จำกัดไม่เกิน 20 ราย/ประกาศ/วัน และ 50 ราย/วัน","You only see how many buyers match, never who — buyers choose whether to reach out. Limited to 20 per listing per day and 50 per day overall."),
 ("rm_check","ตรวจจำนวนที่ตรง","Check matches"),("rm_matching","ผู้ซื้อที่ตรง","Matching buyers"),("rm_send","ส่งข้อเสนอ","Send suggestions"),("rm_sent","ส่งแล้ว","Sent"),("rm_no_listings","คุณยังไม่มีประกาศที่เผยแพร่","You have no published listings yet"),
 ("err_reverse_limit","ส่งครบโควตาของวันนี้แล้ว","Today's sending limit has been reached"),
])

# ───────────── เฟส 6: AI ─────────────
many([
 ("navAdminAi","AI และโมเดล","AI & models"),("navAdminPrompts","คำสั่งของ AI","AI prompts"),("navAssistant","ผู้ช่วย AI","AI assistant"),("navAuspicious","ฤกษ์โอน/เข้าอยู่","Auspicious dates"),("navAdminAvatar","อวตาร AI / TAKRA","AI avatar / TAKRA"),
 ("adm_ai_title","AI และโมเดล","AI & models"),("adm_ai_desc","เลือกผู้ให้บริการและโมเดลต่อ \"ชนิดงาน\" พร้อม fallback อัตโนมัติ — key เก็บแบบเข้ารหัสและไม่แสดงกลับ ทุกการเรียกผ่านโควตาต่อผู้ใช้ต่อวัน","Pick the provider and model per task kind with automatic fallback — keys are stored encrypted and never shown back; every call passes a per-user daily quota."),
 ("adm_ai_providers","ผู้ให้บริการ","Providers"),("adm_ai_key_env","ตั้งค่าไว้ที่เซิร์ฟเวอร์ (env)","Set on the server (env)"),("adm_ai_list_models","ดึงรายการรุ่นจากผู้ให้บริการ","List models from the provider"),
 ("adm_ai_limit","โควตา AI ต่อผู้ใช้ต่อวัน","AI calls per user per day"),("adm_ai_routes","เส้นทางต่อชนิดงาน","Routes per task kind"),("adm_ai_effect","มีผลภายใน 1 นาที","Takes effect within a minute"),
 ("adm_ai_primary","หลัก","Primary"),("adm_ai_fallback","สำรอง","Fallback"),("adm_ai_none","ไม่มี","None"),("adm_ai_model","รุ่น (ว่าง = ค่าเริ่มต้น)","Model (blank = default)"),("adm_ai_test","ทดสอบ","Test"),("adm_ai_test_ok","ทดสอบผ่าน","Test passed"),("adm_ai_events","เหตุการณ์ล่าสุด (fallback/error)","Latest events (fallback/error)"),
 ("err_ai_provider_no_key","ผู้ให้บริการที่ยังไม่มี key เลือกเป็นหลัก/สำรองไม่ได้","A provider without a key cannot be primary or fallback"),("err_ai_model","ชื่อรุ่นไม่ถูกต้อง","Invalid model id"),("err_ai_task_locked","งานนี้ล็อกไว้ ไม่ให้เพิ่มคำสั่ง","This task is locked against prompt additions"),
 ("err_prompt_rejected","คำสั่งไม่ผ่านการตรวจความปลอดภัย","The prompt addition failed the safety checks"),("err_prompt_review_unavailable","ตรวจความปลอดภัยด้วย AI ไม่ได้ในตอนนี้ จึงยังไม่บันทึก (ตั้ง key ก่อน)","The AI safety review is unavailable, so nothing was saved (set a key first)"),
 ("adm_prompts_title","คำสั่งของ AI","AI prompts"),("adm_prompts_desc","คำสั่งหลักอยู่ในโค้ด (แก้ด้วย deploy) — แอดมินเพิ่มข้อความต่อท้ายได้เฉพาะงานที่ไม่ล็อก และต้องผ่านด่านตรวจในโค้ดกับ AI reviewer ก่อนบันทึก","Core prompts live in code; admins can only append text to unlocked tasks, after passing the code screen and an AI reviewer."),
 ("adm_prompts_locked","ล็อกไว้","Locked"),("adm_prompts_system","คำสั่งหลักที่ส่งจริง","System prompt actually sent"),("adm_prompts_extra","คำสั่งเพิ่ม (ปรับน้ำเสียง/การเน้นเท่านั้น ≤ 1,500 ตัวอักษร)","Extra instructions (tone/emphasis only, ≤ 1,500 chars)"),("adm_prompts_history","ประวัติ","History"),
])

many([
 ("as_title","ผู้ช่วย AI","AI assistant"),("as_desc","ถามหาทรัพย์ เปรียบเทียบ หรือให้ช่วยอธิบายคะแนนฮวงจุ้ย — ตอบจากข้อมูลประกาศจริงเท่านั้น","Ask for properties, compare them or have a feng shui score explained — answers come from real listing data only."),
 ("as_empty","ลองถามเช่น","Try asking"),("as_idea1","บ้านเดี่ยว นนทบุรี งบไม่เกิน 5 ล้าน 3 ห้องนอน","A house in Nonthaburi under 5M THB with 3 bedrooms"),("as_idea2","เช่าคอนโดใกล้รถไฟฟ้า ไม่เกิน 20,000 บาท","Condo to rent near the metro under 20,000 THB"),("as_idea3","ช่วยอธิบายคะแนนฮวงจุ้ยของทรัพย์ที่ฉันเปิดอยู่","Explain the feng shui score of the property I am viewing"),
 ("as_placeholder","พิมพ์คำถามของคุณ…","Type your question…"),("as_thinking","กำลังหาข้อมูล…","Looking it up…"),("as_disclaimer","ผู้ช่วยตอบจากข้อมูลในระบบ อาจผิดพลาดได้ — ตรวจโฉนดและเอกสารด้วยตนเองก่อนตัดสินใจเสมอ","The assistant answers from data in the system and can be wrong — always check the title deed and documents yourself."),
 ("err_ai_unavailable","ผู้ช่วย AI ยังไม่เปิดใช้ (แอดมินยังไม่ได้ตั้งค่า)","The AI assistant is not enabled yet (admin setup pending)"),("err_ai_quota","ใช้ AI ครบโควตาของวันนี้แล้ว","You have used today's AI quota"),("err_ai_failed","AI ตอบไม่สำเร็จ ลองใหม่อีกครั้ง","The AI request failed — please try again"),("err_ai_unsafe","คำตอบจาก AI ไม่ผ่านการตรวจความปลอดภัย จึงไม่แสดง","The AI answer failed the safety check and was not shown"),
 ("err_floorplan_missing","ยังไม่มีรูปผังห้อง — อัปโหลดผังห้องก่อน","No floor plan image yet — upload one first"),("err_map_data_missing","ยังไม่มีข้อมูลสถานที่รอบทรัพย์ (ต้องเผยแพร่และมีพิกัดก่อน)","No surroundings data yet (publish with coordinates first)"),
 ("aa_title","บทวิเคราะห์โดย AI","AI analysis"),("aa_run","ให้ AI วิเคราะห์ทรัพย์นี้","Analyse this property with AI"),("aa_note","เรียบเรียงจากข้อเท็จจริงที่ระบบคำนวณ ไม่ใช่คำแนะนำการลงทุนหรือกฎหมาย","Composed from facts computed by the system — not investment or legal advice."),
 ("nl_label","ค้นหาด้วยประโยค","Search in plain words"),("nl_placeholder","เช่น บ้านเดี่ยวนนทบุรี ไม่เกิน 5 ล้าน 3 ห้องนอน","e.g. a house in Nonthaburi under 5M with 3 bedrooms"),("nl_go","ให้ AI ค้นหา","Ask AI"),
 ("aw_write_th","ให้ AI เขียนคำบรรยาย (ไทย)","AI: write description (Thai)"),("aw_write_en","ให้ AI เขียนคำบรรยาย (อังกฤษ)","AI: write description (English)"),("aw_th_en","แปลไทย → อังกฤษ","Translate Thai → English"),("aw_en_th","แปลอังกฤษ → ไทย","Translate English → Thai"),("aw_note","ผลลัพธ์ใส่ในช่องให้คุณแก้ก่อนบันทึก — ตรวจความถูกต้องเสมอ","The result is placed in the field for you to edit before saving — always check it."),
 ("fsg_title","ข้อเสนอแนะฮวงจุ้ยจากผังห้องและแผนที่","Feng shui suggestions from floor plan & map"),("fsg_desc","ระบบอ่านผังห้อง/ตำแหน่งแล้วเสนอ flag ให้ — สถานะ \"รอยืนยัน\" จนกว่าคุณกดยอมรับ และไม่ใช้คำนวณคะแนนก่อนยืนยัน","The system reads the plan/location and proposes flags — they stay pending until you accept and are not scored before that."),
 ("fsg_floorplan","วิเคราะห์ผังห้องด้วย AI","Analyse floor plan with AI"),("fsg_map","ดึงข้อเสนอแนะจากแผนที่","Suggest from the map"),("fsg_need_floorplan","อัปโหลดรูป \"ผังห้อง\" ในขั้นรูปภาพก่อนจึงจะวิเคราะห์ได้","Upload a floor plan image in the photos step first"),("fsg_done","เสร็จแล้ว","Done"),
 ("fsg_pending","รอยืนยัน","Pending"),("fsg_accept","ยอมรับ","Accept"),("fsg_reject","ไม่ใช่","Reject"),("fsg_src_floorplan","จากผังห้อง","from floor plan"),("fsg_src_map","จากแผนที่","from map"),
 ("scr_title","ผลคัดกรองอัตโนมัติ","Automatic screening"),("scr_risk","ความเสี่ยง","Risk"),("scr_risk_low","ต่ำ","low"),("scr_risk_medium","ปานกลาง","medium"),("scr_risk_high","สูง","high"),("scr_rescreen","คัดกรองซ้ำ","Re-screen"),("scr_none","ยังไม่มีผลคัดกรอง","No screening yet"),("scr_note","เป็นข้อมูลประกอบ ทีมงานเป็นผู้ตัดสิน","Supporting information only — staff decide"),
 ("scr_code","กฎในระบบ","Built-in rules"),("scr_text","AI ข้อความ","AI text"),("scr_vision","AI รูปภาพ","AI photos"),
])

many([
 ("au_title","ฤกษ์โอนกรรมสิทธิ์/เข้าอยู่","Auspicious dates"),("au_desc","เลือกวันตามตำราจีน (เทพประจำวัน + การชงกับปีเกิด) — เป็นความเชื่อ ใช้ประกอบการตัดสินใจเท่านั้น","Dates chosen by Chinese almanac rules (day officer + clash with birth year) — a belief, for reference only."),
 ("au_purpose","จุดประสงค์","Purpose"),("au_transfer","โอนกรรมสิทธิ์/ทำสัญญา","Title transfer / signing"),("au_move_in","เข้าอยู่/ย้ายเข้า","Moving in"),("au_from","เริ่มจากวันที่","Start date"),("au_days","กี่วัน","Days"),("au_go","ค้นหาฤกษ์","Find dates"),
 ("au_using_profile","ใช้ปีเกิดของคุณและครอบครัวในการตรวจการชง","Using your and your household's birth years to check clashes"),("au_no_profile","ยังไม่ได้ใช้ปีเกิด — ตั้งโปรไฟล์ที่หน้าฮวงจุ้ยเพื่อตรวจการชง","Birth years not used — set up your profile on the feng shui page to check clashes"),
 ("au_best","วันที่เหมาะ","Best dates"),("au_none","ไม่มีวันที่เหมาะในช่วงนี้ ลองขยายช่วงวัน","No suitable dates in this range — widen it"),
 ("au_r_clash_birth","ชงกับปีเกิด","clashes with a birth year"),("au_r_clash_year","ชงกับปีนี้ (歲破)","clashes with the year"),("au_r_avoid_officer","เทพวันไม่ดี","unfavourable officer"),("au_r_move_in_jian","วัน 建 ไม่นิยมเข้าอยู่","jian day not favoured for moving in"),
 ("au_boundary","ใกล้ขอบเดือนจีน ผลอาจคลาดเคลื่อน","near a month boundary — may be off"),("au_note","ไม่รวมวันหยุดราชการไทย ตรวจวันทำการของสำนักงานที่ดินก่อนนัดหมาย","Thai public holidays are not included — check Land Office working days."),
 ("ren_title","แผนปรับปรุงเบื้องต้น (Feng Shui Renovation)","Feng shui renovation plan"),("ren_desc","เรียงตามน้ำหนักของข้อควรระวัง — เป็นแนวทางตามตำรา ให้ผู้เชี่ยวชาญ/วิศวกรตรวจก่อนทำจริง","Ordered by weight of each caution — guidance from the texts; have a professional or engineer check before building."),
 ("ren_do_first","ควรทำก่อน","Do first"),("ren_then","ทำต่อ","Then"),("ren_none","ไม่มีข้อควรระวังที่ต้องแก้","No cautions to fix"),("ren_no_fix","ยังไม่มีวิธีแก้มาตรฐาน — ปรึกษาผู้เชี่ยวชาญ","No standard remedy — consult an expert"),
])

many([
 ("lv_title","ไลฟ์พาชมทรัพย์","Live property tours"),("lv_desc","ห้องไลฟ์ AI อวตาร และตารางไลฟ์ของเจ้าของ/ทีมงาน","The AI avatar room and the live schedule from owners and staff."),
 ("lv_fallback_title","ห้องไลฟ์ยังไม่เปิด","The live room is not open yet"),("lv_fallback_desc","ระหว่างนี้ถามผู้ช่วย AI ได้ — ตอบจากข้อมูลประกาศจริง","Meanwhile ask the AI assistant — it answers from real listing data."),("lv_open_assistant","คุยกับผู้ช่วย AI","Chat with the AI assistant"),
 ("lv_schedule","ตารางไลฟ์","Live schedule"),("lv_none","ยังไม่มีตารางไลฟ์","No scheduled sessions"),("lv_join","เข้าร่วม","Join"),
 ("lv_p_inapp","ในแอป","In-app"),("lv_p_tiktok","TikTok","TikTok"),("lv_p_line","LINE","LINE"),("lv_p_facebook","Facebook","Facebook"),
 ("lv_owner_title","จัดตารางไลฟ์พาชม","Schedule a live tour"),("lv_owner_desc","เลือกทรัพย์ที่เผยแพร่แล้ว ตั้งเวลา ผู้ที่บันทึกทรัพย์ไว้จะได้รับแจ้งเตือน","Pick a published property and a time — people who saved it get notified."),
 ("lv_session_title","ชื่อรายการไลฟ์","Session title"),("lv_platform","ช่องทาง","Platform"),("lv_url","ลิงก์ไลฟ์ (https)","Live link (https)"),("lv_schedule_btn","ตั้งตารางไลฟ์","Schedule"),
 ("navOwnerLive","จัดตารางไลฟ์","Schedule live"),("nt_live_scheduled","มีไลฟ์พาชมทรัพย์ที่คุณบันทึกไว้","A live tour of a property you saved"),
 ("adm_av_title","อวตาร AI / TAKRA","AI avatar / TAKRA"),("adm_av_desc","ฝังห้องไลฟ์อวตาร, ซิงก์ข้อมูลทรัพย์ให้ TAKRA และโหมดสำรองเป็นผู้ช่วย AI ในแอป","Embed the avatar room, sync property data to TAKRA, and fall back to the in-app AI assistant."),
 ("adm_av_unverified","ยังไม่ได้ยืนยันกับเอกสาร API ของ TAKRA (ยังไม่มีเอกสารสาธารณะ) — รูปแบบ payload เป็นแบบทั่วไป ต้องปรับตามเอกสารจริงก่อนใช้โหมด API","Not yet verified against TAKRA's API docs (none are public) — the payload is generic and must be adjusted to the real docs before using API mode."),
 ("adm_av_embed","ฝังห้องไลฟ์ (iframe)","Embed live room (iframe)"),("adm_av_api","ซิงก์ผ่าน API","Sync via API"),("adm_av_embed_url","URL ห้องไลฟ์ที่จะฝัง (https เฉพาะโดเมนที่อนุญาต)","Live room URL to embed (https, allowed hosts only)"),("adm_av_hosts","โดเมนที่อนุญาต","Allowed hosts"),
 ("adm_av_api_base","ปลายทาง API ซิงก์ทรัพย์ (https)","Property sync API endpoint (https)"),("adm_av_fallback","โหมดสำรอง: แสดงผู้ช่วย AI เมื่อห้องไลฟ์ยังไม่พร้อม","Fallback: show the AI assistant while the room is unavailable"),
 ("err_embed_invalid","URL ต้องเป็น https โดเมนสาธารณะ ไม่ใช่ IP/localhost/พอร์ต","URL must be https on a public domain — no IP, localhost or port"),("err_embed_host","โดเมนนี้ไม่อยู่ในรายการที่อนุญาต","This host is not on the allow-list"),
 ("rule_takra_sync","ซิงก์ทรัพย์ไป TAKRA","Sync properties to TAKRA"),("rp_limit","จำนวนต่อรอบ","Per run"),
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
