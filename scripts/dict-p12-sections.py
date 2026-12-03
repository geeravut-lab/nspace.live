# ข้อความ "ส่วนที่แสดงในหน้าทรัพย์" + ข้อความเข็มทิศตามประเภททรัพย์ — เรียกจาก scripts/dict-p12.py
def S2(rows):
    for r in rows:
        add(r[0], r[1], r[2], r[3] if len(r) > 3 else "")

S2([
 ("sec12_title", "ส่วนที่แสดงในหน้าทรัพย์นี้", "Sections shown on this listing page", "此房源页面显示的板块"),
 ("sec12_desc", "เลือกได้ว่าจะแสดงส่วนไหนให้ผู้เข้าชมเห็น (ค่าเริ่มต้นแสดงทั้งหมด) — ปิดแล้วผู้เข้าชมจะไม่เห็นและใช้งานส่วนนั้นของทรัพย์นี้ไม่ได้ ส่วนเจ้าของและทีมงานยังดูได้", "Choose what visitors see (everything is on by default). When off, visitors can neither see nor use that part for this listing; the owner and staff still can", "选择访客可见的内容（默认全部显示）。关闭后访客无法看到或使用该板块；业主和员工仍可查看"),
 ("sec12_fengshui", "รายงานฮวงจุ้ย", "Feng shui report", "风水报告"),
 ("sec12_fengshui_hint", "สรุปคะแนน ผังทิศ และข้อควรระวัง รวมหน้ารายงานฉบับเต็ม", "Score, direction chart and cautions, including the full report page", "评分、方位图与注意事项，含完整报告页"),
 ("sec12_compass", "ตรวจทิศด้วยเข็มทิศมือถือ", "Phone-compass direction check", "手机指南针方位检查"),
 ("sec12_compass_hint", "ให้ผู้ซื้อวัดทิศที่หน้างานเทียบกับที่ประกาศ (แสดงเมื่อกรอกทิศไว้)", "Lets buyers measure the facing direction on site against the listing (shown when a direction is entered)", "让买家现场测量朝向并与房源信息比对（填写朝向时显示）"),
 ("sec12_ai", "บทวิเคราะห์โดย AI", "AI analysis", "AI 分析"),
 ("sec12_ai_hint", "ผู้เข้าชมกดขอให้ AI สรุปจุดเด่น/ข้อควรระวังของทรัพย์นี้ได้", "Visitors can ask AI to summarise the strengths and cautions of this listing", "访客可请 AI 总结此房源的优点与注意事项"),
 ("sec12_avatar", "อวตาร AI ผู้ช่วยพาชม", "AI avatar guide", "AI 虚拟导览员"),
 ("sec12_avatar_hint", "ห้องอวตารพาชมทรัพย์/ผู้ช่วย AI (ต้องเปิดฟีเจอร์ที่แอดมินด้วย)", "The avatar tour room / AI helper (the admin feature switch must also be on)", "虚拟导览/AI 助手（还需管理员开启该功能）"),
 ("sec12_global_off", "ปิดอยู่ทั้งระบบโดยแอดมิน", "Switched off site-wide by the admin", "已被管理员全站关闭"),
 ("err_section_off", "เจ้าของทรัพย์ปิดส่วนนี้ไว้", "The lister has switched this section off", "业主已关闭此板块"),
])

KINDS = {
 "house": ("ตรวจทิศหน้าบ้านด้วยเข็มทิศมือถือ", "ทิศหน้าบ้านที่ประกาศ", "ยืนที่ประตูหลัก หันหลังให้ตัวบ้าน แล้วหันหน้าออกไปทางที่บ้านหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่ประตูหลักอีกครั้ง", "ทิศหน้าบ้าน", "จุดทอง = ทิศหน้าบ้านที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the front-of-house direction with your phone compass", "Front direction in the listing", "Stand at the main door with your back to the house, face the way the house faces, hold the phone flat and away from metal or magnets, then tap use.", "Close — measure again at the main door", "House facing direction", "Gold dot = the house's facing direction in the listing (when you face it, the dot sits under the arrow)"),
 "condo": ("ตรวจทิศหน้าห้อง/ระเบียงด้วยเข็มทิศมือถือ", "ทิศหน้าห้อง/ระเบียงที่ประกาศ", "ยืนที่ระเบียงหรือหน้าต่างบานหลักของห้อง หันหลังให้ห้อง แล้วหันหน้าออกไปทางที่ห้องหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก (ราวระเบียงทำให้ค่าเพี้ยนได้) แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่ระเบียงห่างจากราวโลหะ", "ทิศหน้าห้อง / ระเบียง", "จุดทอง = ทิศหน้าห้อง/ระเบียงที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the room / balcony direction with your phone compass", "Room / balcony direction in the listing", "Stand on the balcony or at the main window with your back to the room, face the way the room faces, hold the phone flat and away from metal or magnets (balcony rails can skew it), then tap use.", "Close — measure again on the balcony away from metal railings", "Room / balcony facing direction", "Gold dot = the room/balcony direction in the listing (when you face it, the dot sits under the arrow)"),
 "building": ("ตรวจทิศด้านหน้าอาคารด้วยเข็มทิศมือถือ", "ทิศด้านหน้าอาคารที่ประกาศ", "ยืนที่ทางเข้าหลักของอาคาร หันหลังให้ตัวอาคาร แล้วหันหน้าออกไปทางที่ด้านหน้าอาคารหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่ทางเข้าหลักอีกครั้ง", "ทิศด้านหน้าอาคาร", "จุดทอง = ทิศด้านหน้าอาคารที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the building-front direction with your phone compass", "Building front direction in the listing", "Stand at the main entrance with your back to the building, face the way the front faces, hold the phone flat and away from metal or magnets, then tap use.", "Close — measure again at the main entrance", "Building front direction", "Gold dot = the building's front direction in the listing (when you face it, the dot sits under the arrow)"),
 "warehouse": ("ตรวจทิศด้านหน้าโกดัง/โรงงานด้วยเข็มทิศมือถือ", "ทิศด้านหน้าโกดัง/โรงงานที่ประกาศ", "ยืนที่ประตูทางเข้าหลักหรือประตูรับ-ส่งสินค้า หันหลังให้ตัวอาคาร แล้วหันหน้าออกไปทางที่ด้านหน้าหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก (โครงเหล็กและประตูม้วนทำให้ค่าเพี้ยนได้) แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่ลานหน้าอาคาร ห่างจากโครงเหล็ก", "ทิศด้านหน้าโกดัง/โรงงาน", "จุดทอง = ทิศด้านหน้าโกดัง/โรงงานที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the warehouse / factory front direction with your phone compass", "Warehouse / factory front direction in the listing", "Stand at the main entrance or loading door with your back to the building, face the way the front faces, hold the phone flat and away from metal or magnets (steel frames and roller doors can skew it), then tap use.", "Close — measure again in the yard away from steel frames", "Warehouse / factory front direction", "Gold dot = the warehouse/factory front direction in the listing (when you face it, the dot sits under the arrow)"),
 "land": ("ตรวจทิศด้านหน้าที่ดินด้วยเข็มทิศมือถือ", "ทิศด้านหน้าที่ดิน (ด้านติดถนน/ทางเข้า) ที่ประกาศ", "ยืนที่แนวหน้าที่ดินด้านที่ติดถนนหรือทางเข้า หันหลังให้ที่ดิน แล้วหันหน้าออกไปทางถนน ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก/รั้วเหล็ก แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่กึ่งกลางแนวหน้าที่ดิน", "ทิศด้านหน้าที่ดิน", "จุดทอง = ทิศด้านหน้าที่ดินที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the land's frontage direction with your phone compass", "Land frontage direction (road side) in the listing", "Stand on the road- or entrance-side boundary with your back to the land, face the road, hold the phone flat and away from metal, magnets or steel fences, then tap use.", "Close — measure again at the middle of the frontage", "Land frontage direction", "Gold dot = the land's frontage direction in the listing (when you face it, the dot sits under the arrow)"),
 "other": ("ตรวจทิศด้านหน้าของทรัพย์ด้วยเข็มทิศมือถือ", "ทิศด้านหน้าที่ประกาศ", "ยืนที่ทางเข้าหลักของทรัพย์ หันหลังให้ตัวทรัพย์ แล้วหันหน้าออกไปทางที่ด้านหน้าหันหน้า ถือมือถือแนวราบ ห่างจากโลหะ/แม่เหล็ก แล้วกดใช้ค่านี้", "ใกล้เคียง — ลองวัดซ้ำที่ทางเข้าหลักอีกครั้ง", "ทิศด้านหน้า", "จุดทอง = ทิศด้านหน้าที่ประกาศ (เมื่อหันไปทางนั้น จุดทองจะอยู่ใต้ลูกศร)",
   "Check the front direction with your phone compass", "Front direction in the listing", "Stand at the main entrance with your back to the property, face the way the front faces, hold the phone flat and away from metal or magnets, then tap use.", "Close — measure again at the main entrance", "Front facing direction", "Gold dot = the front direction in the listing (when you face it, the dot sits under the arrow)"),
}
for k, v in KINDS.items():
    S2([(f"fck_{k}_title", v[0], v[6]), (f"fck_{k}_listed", v[1], v[7]), (f"fck_{k}_how", v[2], v[8]), (f"fck_{k}_close", v[3], v[9]), (f"fck_{k}_fact", v[4], v[10]), (f"fck_{k}_gold", v[5], v[11])])

# ───────── หน้าแรก: ส่วน "บริการ" (ประโยชน์ที่ลูกค้าได้ต่อกลุ่ม + ปุ่มไปหน้าบริการทั้งหมด) ─────────
S2([
 ("h_svc_title", "บริการครบ จบในที่เดียว", "Every property service, in one place", "房产服务，一站搞定"),
 ("h_svc_sub", "ตั้งแต่ตรวจก่อนซื้อ ปรับปรุง ย้ายเข้า ไปจนถึงดูแลต่อเนื่อง — เลือกบริการ ดูราคาและขั้นตอนก่อนตัดสินใจ แล้วติดตามงานในแอปเดียว", "From pre-purchase checks and renovation to moving in and ongoing care — pick a service, see the price and steps first, then follow the work in one app", "从购房前检查、翻新、入住到持续维护 — 先看价格与流程再选择服务，并在同一个应用中跟进进度"),
 ("h_svc_n", "{n} บริการ", "{n} services", "{n} 项服务"),
 ("h_svc_g1", "รู้สภาพจริงและค่าซ่อมโดยประมาณก่อนจ่ายเงิน ได้รายงานพร้อมรูปหลักฐาน", "Know the real condition and estimated repair cost before you pay, with a photo-backed report", "付款前了解真实状况与预估维修费，附带照片证据的报告"),
 ("h_svc_g2", "มีผู้เชี่ยวชาญช่วยเรื่องสัญญา การโอน เอกสารและแปล ลดความเสี่ยงที่จะพลาดรายละเอียด", "Specialists help with contracts, transfers, documents and translation, so fewer details slip through", "专业人士协助合同、过户、文件与翻译，减少疏漏"),
 ("h_svc_g3", "เห็นราคา แผนงาน และความคืบหน้ารายวันพร้อมรูป ตรวจรับเป็นข้อ ๆ ก่อนจ่ายงวดสุดท้าย", "See the price, plan and daily progress with photos, and inspect item by item before the final payment", "价格、计划与每日进度（含照片）一目了然，付尾款前逐项验收"),
 ("h_svc_g4", "เข้าอยู่ได้สบายใจ ตั้งแต่ทำความสะอาด ย้ายของ ไปถึงฤกษ์ขึ้นบ้านใหม่", "Move in with ease, from deep cleaning and moving to an auspicious housewarming date", "从深度清洁、搬家到吉日乔迁，轻松入住"),
 ("h_svc_g5", "บ้าน สระ สวน และแอร์ได้รับการดูแลสม่ำเสมอ พร้อมรายงานทุกครั้งที่ช่างเข้าทำ", "Home, pool, garden and A/C kept in shape, with a report after every visit", "房屋、泳池、花园与空调定期维护，每次上门都有报告"),
 ("h_svc_g6", "ทำให้ประกาศน่าสนใจขึ้น ตั้งแต่ถ่ายภาพ จัดบ้าน ไปถึงบริหารทรัพย์เช่าและตรวจสอบผู้เช่า", "Make your listing more appealing, from photography and staging to rental management and tenant screening", "让房源更具吸引力：从摄影、布置到租赁管理与租客审核"),
 ("h_svc_foot", "ผู้ให้บริการต้องผ่านการตรวจเอกสาร (ที่ยังไม่ตรวจแสดงว่า “รอตรวจ”) · ติดตามงานและตรวจรับในระบบ", "Providers go through document checks (anything unchecked shows as “pending review”) · track and sign off the work in the app", "服务商需通过文件审核（未审核的显示为“待审核”）· 在应用内跟进并验收"),
 ("h_svc_cta", "ดูบริการทั้งหมด", "See all services", "查看全部服务"),
])

# ───────── คำเชิญสมัครเป็นผู้ให้บริการ (หน้าแรก + หน้าบริการทั้งหมด) ─────────
S2([
 ("h_prov_title", "เป็นผู้ให้บริการกับ NSpace", "Become a service provider on NSpace", "成为 NSpace 服务商"),
 ("h_prov_desc", "ช่าง ผู้ตรวจบ้าน ทนาย ช่างภาพ หรือทีมบริการ รับงานจากลูกค้าที่กำลังซื้อ-ขาย-เช่าอสังหาริมทรัพย์ได้ในที่เดียว", "Inspectors, contractors, lawyers, photographers and service teams can receive jobs from people buying, selling or renting property, all in one place", "验房师、施工方、律师、摄影师或服务团队，可在同一平台承接买卖租房客户的订单"),
 ("h_prov_s1", "สมัครและเลือกบริการ", "Apply and choose services", "申请并选择服务"),
 ("h_prov_s1d", "เข้าสู่ระบบ แล้วกรอกใบสมัคร เลือกบริการที่ทำได้", "Sign in, fill in the application and pick the services you offer", "登录后填写申请并选择可提供的服务"),
 ("h_prov_s2", "ส่งเอกสารให้ตรวจ", "Submit documents for review", "提交文件审核"),
 ("h_prov_s2d", "อัปโหลดบัตร ใบอนุญาต และผลงาน ทีมงานตรวจรายใบ (ที่ยังไม่ตรวจแสดงว่า “รอตรวจ”)", "Upload ID, licences and past work; our team reviews each one (anything unchecked shows as “pending review”)", "上传证件、执照与作品，团队逐项审核（未审核显示为“待审核”）"),
 ("h_prov_s3", "รับงานและรับเงิน", "Get jobs and get paid", "接单并收款"),
 ("h_prov_s3d", "เมื่ออนุมัติแล้วรับงานตามราคาที่ตั้ง อัปเดตความคืบหน้าในแอป และรับเงินตามงวดที่ตรวจรับแล้ว", "Once approved, take jobs at your set prices, post progress in the app and be paid per milestone after sign-off", "审核通过后按设定价格接单，在应用内更新进度，验收后按期收款"),
 ("h_prov_cta", "สมัครเป็นผู้ให้บริการ", "Apply as a provider", "申请成为服务商"),
])

# ───────── โน้ตสำหรับผู้ที่ยังไม่ล็อกอิน: ฟีเจอร์ AI ต้องเข้าสู่ระบบ ─────────
S2([
 ("ai_login_note", "ฟีเจอร์ AI (ผู้ช่วย AI, ค้นหาด้วยภาษาธรรมดา, วิเคราะห์ทรัพย์) ใช้ได้เมื่อเข้าสู่ระบบ — สมัครฟรี ส่วนการค้นหา ดูทรัพย์ และดูข้อมูลทั่วไปใช้ได้โดยไม่ต้องล็อกอิน", "AI features (AI assistant, plain-language search, property analysis) are available after you sign in — it's free to sign up. Searching, browsing listings and general information work without an account.", "AI 功能（AI 助手、自然语言搜索、房源分析）登录后即可使用，注册免费。搜索、浏览房源和一般信息无需登录。"),
 ("ai_login_cta", "เข้าสู่ระบบ / สมัครฟรี", "Sign in / Sign up free", "登录 / 免费注册"),
])
