#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-listings.ts จากตารางสามช่อง (key, ไทย, English) — ไทยกับอังกฤษมาจากแหล่งเดียวกัน คีย์จึงตรงกันเสมอ
# ใช้: python3 scripts/dict-listings.py   (แก้ข้อความที่ไฟล์นี้ แล้วรันใหม่)
import json, pathlib

T = []
def add(key, th, en): T.append((key, th, en))

# ───── ประเภททรัพย์ / แหล่งที่มา / สถานะ ─────
for k, th, en in [
 ("condo","คอนโดมิเนียม","Condominium"),("house","บ้านเดี่ยว","Detached house"),("townhouse","ทาวน์เฮาส์ / ทาวน์โฮม","Townhouse"),
 ("twin_house","บ้านแฝด","Twin house"),("land","ที่ดินเปล่า","Vacant land"),("shophouse","อาคารพาณิชย์ / ตึกแถว","Shophouse"),
 ("office","สำนักงาน","Office"),("retail","ร้านค้า / พื้นที่ค้าปลีก","Retail space"),("warehouse","โกดัง","Warehouse"),
 ("factory","โรงงาน","Factory"),("hotel","โรงแรม / รีสอร์ท","Hotel / resort"),("pool_villa","พูลวิลล่า","Pool villa"),("other","อื่น ๆ","Other")]:
    add(f"type_{k}", th, en)
for k, th, en, dth, den in [
 ("resale","มือสอง","Resale","บ้าน/คอนโดมือสอง เจ้าของขายเอง","Pre-owned, sold by the owner"),
 ("new_project","โครงการใหม่","New project","ทรัพย์ใหม่จากโครงการหรือผู้พัฒนา","New units from a developer project"),
 ("bank_npa","ทรัพย์ธนาคาร (NPA)","Bank-owned (NPA)","ทรัพย์ที่สถาบันการเงินรอการขาย","Assets held for sale by a financial institution"),
 ("auction","ขายทอดตลาด","Auction","ทรัพย์ที่ขายผ่านการประมูล","Assets sold through auction")]:
    add(f"source_{k}", th, en); add(f"source_desc_{k}", dth, den)
for k, th, en in [
 ("draft","ร่าง","Draft"),("pending_review","รอตรวจ","Pending review"),("published","เผยแพร่แล้ว","Published"),("reserved","จองแล้ว","Reserved"),
 ("sold","ขายแล้ว","Sold"),("rented","เช่าแล้ว","Rented"),("archived","เก็บเข้าคลัง","Archived"),("rejected","ไม่ผ่านการตรวจ","Rejected"),("expired","หมดอายุ","Expired")]:
    add(f"status_{k}", th, en)

# ───── รูปแบบข้อเสนอ ─────
for k, th, en, dth, den in [
 ("sale","ขาย","Sale","ซื้อขายกรรมสิทธิ์","Ownership sale"),
 ("rent","เช่า (รายเดือน/รายปี)","Rent (monthly / yearly)","สัญญาเช่าระยะยาว ตั้งแต่ 1 เดือนขึ้นไป","Long-term lease from 1 month"),
 ("rent_short","เช่าระยะสั้น 2–4 สัปดาห์","Short stay 2–4 weeks","เฉพาะทรัพย์ที่มีใบอนุญาตโรงแรม/เลขรับแจ้ง และทีมงานตรวจแล้ว","Only for properties with a hotel licence / notification number verified by our team"),
 ("leasehold","เซ้ง / เช่าระยะยาว (Leasehold)","Leasehold (long lease)","เช่าระยะยาว สูงสุด 30 ปี","Long lease, up to 30 years"),
 ("rent_to_own","เช่าซื้อ (Rent-to-own)","Rent-to-own","เช่าอยู่ก่อน มีสิทธิ์ซื้อในราคาที่ตกลงไว้","Rent now with an option to buy at an agreed price"),
 ("down_transfer","ขายดาวน์ (โอนสิทธิ์)","Down-payment transfer","โอนสิทธิ์สัญญาจะซื้อจะขายกับโครงการ","Transfer of a developer purchase agreement")]:
    add(f"offer_{k}", th, en); add(f"offer_desc_{k}", dth, den)
for k, th, en in [("total","รวม","total"),("month","เดือน","month"),("week","สัปดาห์","week"),("night","คืน","night"),("year","ปี","year")]:
    add(f"unit_{k}", th, en)

for k, th, en in [("unfurnished","ไม่มีเฟอร์นิเจอร์","Unfurnished"),("partly","เฟอร์นิเจอร์บางส่วน","Partly furnished"),("fully","เฟอร์นิเจอร์ครบ","Fully furnished")]:
    add(f"furnished_{k}", th, en)
for k, th, en in [("freehold","กรรมสิทธิ์เต็ม (Freehold)","Freehold"),("leasehold","สิทธิการเช่า (Leasehold)","Leasehold"),("condo_unit","ห้องชุด (โฉนดห้องชุด)","Condo unit title"),("other","อื่น ๆ","Other")]:
    add(f"tenure_{k}", th, en)
for k, th, en in [
 ("pool","สระว่ายน้ำ","Swimming pool"),("gym","ฟิตเนส","Gym"),("security_24h","รปภ. 24 ชม.","24h security"),("cctv","กล้องวงจรปิด","CCTV"),
 ("parking","ที่จอดรถ","Parking"),("garden","สวน","Garden"),("elevator","ลิฟต์","Elevator"),("sauna","ซาวน่า","Sauna"),("playground","สนามเด็กเล่น","Playground"),
 ("coworking","โคเวิร์กกิ้งสเปซ","Co-working space"),("pet_friendly","เลี้ยงสัตว์ได้","Pet friendly"),("smart_home","สมาร์ทโฮม","Smart home"),
 ("solar","โซลาร์เซลล์","Solar panels"),("balcony","ระเบียง","Balcony"),("river_view","วิวแม่น้ำ","River view"),("sea_view","วิวทะเล","Sea view"),
 ("mountain_view","วิวภูเขา","Mountain view"),("city_view","วิวเมือง","City view"),("ev_charger","ที่ชาร์จรถ EV","EV charger"),("maid_room","ห้องแม่บ้าน","Maid room")]:
    add(f"amenity_{k}", th, en)
for k, th, en in [("N","เหนือ","North"),("NE","ตะวันออกเฉียงเหนือ","North-east"),("E","ตะวันออก","East"),("SE","ตะวันออกเฉียงใต้","South-east"),
                  ("S","ใต้","South"),("SW","ตะวันตกเฉียงใต้","South-west"),("W","ตะวันตก","West"),("NW","ตะวันตกเฉียงเหนือ","North-west")]:
    add(f"dir_{k}", th, en)

# ───── คำเตือน/ข้อสังเกตทางกฎหมาย (แสดงให้เจ้าของและทีมงาน) ─────
add("flag_rent_over_cap","เงินประกัน + ค่าเช่าล่วงหน้ารวมเกินเพดานที่ตั้งไว้ — ถ้าคุณมีห้องให้เช่า 3 ห้องขึ้นไป ประกาศ สคบ. (2568) ห้ามเกิน 3 เดือน","Deposit + advance rent exceeds the configured cap — landlords with 3+ units are limited to 3 months under the 2025 consumer notice")
add("flag_lease_must_register","สัญญาเช่าเกิน 3 ปีต้องจดทะเบียนที่สำนักงานที่ดิน มิฉะนั้นบังคับได้เพียง 3 ปี (ป.พ.พ. ม.538)","Leases over 3 years must be registered at the Land Office, otherwise enforceable for only 3 years (CCC s.538)")
add("flag_rent_to_own_written","เช่าซื้อต้องทำเป็นหนังสือจึงสมบูรณ์ (ป.พ.พ. ม.572)","Hire-purchase must be in writing to be valid (CCC s.572)")
add("flag_down_developer_consent","การโอนสิทธิ์ขายดาวน์มักต้องได้รับความยินยอมจากโครงการและเสียค่าธรรมเนียม","Transferring a down-payment contract usually needs developer consent and a fee")

# ───── ตรวจความพร้อมก่อนส่งตรวจ ─────
for k, th, en in [
 ("title","ใส่ชื่อประกาศ (อย่างน้อย 8 ตัวอักษร ภาษาไทยหรืออังกฤษ)","Add a title (at least 8 characters, Thai or English)"),
 ("description","เขียนรายละเอียด (อย่างน้อย 40 ตัวอักษร)","Write a description (at least 40 characters)"),
 ("province","เลือกจังหวัด","Choose the province"),("location","ปักหมุดตำแหน่งบนแผนที่","Drop a pin on the map"),
 ("area","ใส่ขนาดพื้นที่","Enter the area"),("offer","เปิดอย่างน้อยหนึ่งรูปแบบข้อเสนอ (ซื้อ/เช่า/อื่น ๆ)","Enable at least one offer (sale / rent / other)"),
 ("offer_invalid","แก้ข้อมูลข้อเสนอที่ยังไม่ถูกต้อง","Fix the offers that have errors"),
 ("images","อัปโหลดรูปอย่างน้อย 3 รูป","Upload at least 3 photos"),("images_max","รูปเกินจำนวนที่กำหนด","Too many photos")]:
    add(f"problem_{k}", th, en)

# ───── ข้อผิดพลาด ─────
for k, th, en in [
 ("listing_role","ต้องเป็นเจ้าของทรัพย์หรือนายหน้าที่ยืนยันแล้วจึงจะลงประกาศได้ (เพิ่มบทบาทเจ้าของได้ที่หน้าบัญชี)","Only property owners or verified agents can list (add the owner role in your account)"),
 ("listing_disabled","ผู้ดูแลระบบปิดการลงประกาศของบทบาทนี้ไว้ชั่วคราว","An admin has temporarily turned off listing for this role"),
 ("listing_notfound","ไม่พบประกาศนี้","Listing not found"),
 ("listing_locked","ประกาศอยู่ระหว่างตรวจ แก้ไขไม่ได้ (กดถอนกลับเป็นร่างก่อน)","This listing is under review and cannot be edited (withdraw it to draft first)"),
 ("listing_invalid","ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบช่องที่กรอก","Invalid data. Please check the fields"),
 ("listing_incomplete","ข้อมูลยังไม่ครบ ดูรายการที่ต้องแก้ด้านล่าง","Listing is incomplete — see what is missing below"),
 ("listing_transition","เปลี่ยนสถานะนี้ไม่ได้ในตอนนี้","This status change is not allowed right now"),
 ("listing_delete_live","ต้องเก็บประกาศที่เผยแพร่อยู่เข้าคลังก่อนจึงจะลบได้","Archive a live listing before deleting it"),
 ("listing_restore_expired","เกิน 90 วันแล้ว กู้คืนเองไม่ได้ กรุณาติดต่อทีมงาน","Over 90 days — please contact the team to restore"),
 ("offer_invalid","ข้อเสนอบางรายการยังไม่ถูกต้อง","Some offers are invalid"),
 ("offer_type","ชนิดข้อเสนอไม่ถูกต้อง","Invalid offer type"),
 ("offer_price","ราคาต้องมากกว่า 0","Price must be greater than 0"),
 ("offer_months","จำนวนเดือนไม่ถูกต้อง (0–24)","Invalid number of months (0–24)"),
 ("offer_short_days","เช่าระยะสั้นต้องกำหนดระยะเวลา 14–29 วัน (ต่ำกว่า 30 วัน)","Short stays need a term between 14 and 29 days (under 30)"),
 ("offer_license_required","เช่าระยะสั้นต้องระบุชนิดและเลขที่ใบอนุญาตโรงแรม/เลขรับแจ้ง","Short stays need the hotel licence / notification type and number"),
 ("offer_license_format","เลขที่ใบอนุญาตไม่ถูกต้อง (3–40 ตัวอักษร ตัวเลข / . -)","Invalid licence number (3–40 characters: letters, digits, / . -)"),
 ("offer_unit","เช่าระยะสั้นคิดราคาต่อสัปดาห์หรือต่อคืนเท่านั้น","Short-stay prices are per week or per night only"),
 ("offer_lease_years","ระยะเวลาเช่าต้องอยู่ระหว่าง 1–30 ปี","Lease term must be between 1 and 30 years"),
 ("offer_option_price","เช่าซื้อต้องระบุราคาที่ใช้สิทธิ์ซื้อ","Rent-to-own needs the option purchase price"),
 ("offer_credit","สัดส่วนค่าเช่าที่หักราคาซื้อต้องอยู่ที่ 0–100%","Rent credit must be 0–100%"),
 ("offer_option_months","ระยะเวลาใช้สิทธิ์ต้องอยู่ที่ 1–120 เดือน","Option period must be 1–120 months"),
 ("offer_down_paid","ขายดาวน์ต้องระบุเงินดาวน์ที่ชำระแล้ว","Down-payment transfer needs the amount already paid"),
 ("offer_remaining","ยอดคงเหลือไม่ถูกต้อง","Invalid remaining balance"),
 ("media_link","ลิงก์ต้องเป็น https จาก YouTube / Vimeo (วิดีโอ) หรือ Matterport / Kuula / Momento360 / Roundme (360°)","Link must be https from YouTube / Vimeo (video) or Matterport / Kuula / Momento360 / Roundme (360°)"),
 ("media_limit","จำนวนรูป/ลิงก์เต็มแล้ว","Media limit reached"),
 ("review_note","กรุณาระบุเหตุผลที่ไม่ผ่าน (อย่างน้อย 5 ตัวอักษร)","Please give a reason (at least 5 characters)"),
 ("favorite","บันทึกรายการโปรดไม่สำเร็จ","Could not update favourites"),
 ("upload_failed","อัปโหลดรูปไม่สำเร็จ","Photo upload failed"),
 ("legal_invalid","ค่าที่กรอกไม่ถูกต้อง (เช่าระยะสั้นต้องต่ำกว่า 30 วัน)","Invalid values (short stays must be under 30 days)"),
 ("location_denied","ไม่ได้รับอนุญาตให้ใช้ตำแหน่งของคุณ","Permission to use your location was denied")]:
    add(f"err_{k}", th, en)

# ───── ป้ายช่องกรอก ─────
for k, th, en in [
 ("title_th","ชื่อประกาศ (ไทย)","Title (Thai)"),("title_en","ชื่อประกาศ (อังกฤษ)","Title (English)"),
 ("desc_th","รายละเอียด (ไทย)","Description (Thai)"),("desc_en","รายละเอียด (อังกฤษ)","Description (English)"),
 ("province","จังหวัด","Province"),("district","เขต / อำเภอ","District"),("subdistrict","แขวง / ตำบล","Sub-district"),
 ("project","ชื่อโครงการ / อาคาร","Project / building name"),("address","ที่อยู่เต็ม (ไม่แสดงสาธารณะ)","Full address (private)"),
 ("house_no","บ้านเลขที่ / เลขห้อง (ไม่แสดงสาธารณะ)","House / unit number (private)"),
 ("area_usable","พื้นที่ใช้สอย (ตร.ม.)","Usable area (sqm)"),("area_land","เนื้อที่ดิน (ตร.ว.)","Land area (sq wah)"),
 ("bedrooms","ห้องนอน","Bedrooms"),("bathrooms","ห้องน้ำ","Bathrooms"),("floors","จำนวนชั้น","Floors"),("floor_no","ชั้นที่ตั้งห้อง","Floor of unit"),
 ("parking","ที่จอดรถ (คัน)","Parking (cars)"),("year_built","ปีที่สร้าง (ค.ศ.)","Year built (CE)"),("year_renovated","ปีรีโนเวตล่าสุด (ค.ศ.)","Last renovated (CE)"),
 ("furnished","เฟอร์นิเจอร์","Furnishing"),("tenure","ประเภทกรรมสิทธิ์","Tenure"),("foreign_quota","อยู่ในโควตาต่างชาติ (49%)","Within foreign quota (49%)"),
 ("facing","ทิศหน้าบ้าน / หน้าห้อง","Facing direction"),("facing_deg","องศา (0–359)","Degrees (0–359)"),("amenities","สิ่งอำนวยความสะดวก","Amenities"),
 ("precision","ความแม่นยำของตำแหน่งที่แสดง","Displayed location accuracy"),("precision_approx","ประมาณ (วงกลม ~300 ม.)","Approximate (~300 m circle)"),("precision_exact","ตำแหน่งจริง","Exact pin"),
 ("price","ราคา (บาท)","Price (THB)"),("negotiable","ต่อรองได้","Negotiable"),("deposit","เงินประกัน (เดือน)","Deposit (months)"),("advance","ค่าเช่าล่วงหน้า (เดือน)","Advance rent (months)"),
 ("min_term_months","เช่าขั้นต่ำ (เดือน)","Minimum term (months)"),("min_term_days","ระยะเช่า (วัน, 14–29)","Term (days, 14–29)"),("lease_years","ระยะเวลาเช่า (ปี, สูงสุด 30)","Lease term (years, max 30)"),
 ("price_unit","คิดราคาต่อ","Price per"),("license_kind","ชนิดใบอนุญาต","Licence type"),("license_hotel","ใบอนุญาตโรงแรม","Hotel licence"),("license_notify","เลขรับแจ้ง (ที่พัก ≤ 8 ห้อง)","Notification no. (≤ 8 rooms)"),
 ("license_no","เลขที่ใบอนุญาต / เลขรับแจ้ง","Licence / notification no."),("license_status","สถานะการตรวจ","Check status"),
 ("option_price","ราคาที่ใช้สิทธิ์ซื้อ (บาท)","Option purchase price (THB)"),("rent_credit","สัดส่วนค่าเช่าที่หักราคาซื้อ (%)","Share of rent credited to price (%)"),("option_months","ระยะเวลาใช้สิทธิ์ (เดือน)","Option period (months)"),
 ("down_paid","เงินดาวน์ที่ชำระแล้ว (บาท)","Down payment already paid (THB)"),("remaining","ยอดคงเหลือที่ต้องผ่อน/ชำระโครงการ (บาท)","Remaining balance owed to the developer (THB)")]:
    add(f"f_{k}", th, en)
for k, th, en in [("none","ยังไม่ระบุ","Not provided"),("pending","รอทีมงานตรวจ","Awaiting team review"),("verified","ตรวจแล้ว ✓","Verified ✓"),("rejected","ไม่ผ่านการตรวจ","Not verified")]:
    add(f"license_{k}", th, en)

# ───── ตัวช่วยกรอก (wizard) ─────
for k, th, en in [
 ("step_type","ประเภท","Type"),("step_location","ที่ตั้ง","Location"),("step_details","รายละเอียด","Details"),("step_offers","ข้อเสนอ","Offers"),
 ("step_media","รูปและสื่อ","Photos & media"),("step_text","ข้อความ","Description"),("step_review","ตรวจและส่ง","Review & submit"),
 ("wiz_step","ขั้นที่","Step"),("wiz_of","จาก","of"),("wiz_next","ถัดไป","Next"),("wiz_back","ย้อนกลับ","Back"),("wiz_save","บันทึกร่าง","Save draft"),
 ("wiz_saving","กำลังบันทึก…","Saving…"),("wiz_saved","บันทึกอัตโนมัติแล้ว","Auto-saved"),("wiz_unsaved","มีการเปลี่ยนแปลงที่ยังไม่บันทึก","Unsaved changes"),
 ("wiz_submit","ส่งตรวจเพื่อเผยแพร่","Submit for review"),("wiz_publish","เผยแพร่ทันที","Publish now"),("wiz_preview","ดูตัวอย่างหน้าประกาศ","Preview listing"),
 ("wiz_submitted","ส่งตรวจแล้ว — ทีมงานจะตรวจโฉนด/ข้อมูลแล้วเผยแพร่ให้","Submitted — our team will review it before it goes live"),
 ("wiz_ready","ข้อมูลครบแล้ว พร้อมส่งตรวจ","All set — ready to submit"),("wiz_todo","ยังต้องแก้ไข","Still to fix"),
 ("wiz_type_title","คุณจะลงประกาศทรัพย์ประเภทไหน?","What type of property are you listing?"),("wiz_source_title","ทรัพย์นี้เป็น…","This property is…"),
 ("wiz_start","เริ่มกรอกรายละเอียด","Start filling in details"),
 ("wiz_loc_hint","แตะแผนที่หรือลากหมุดไปยังตำแหน่งทรัพย์ ตำแหน่งจริงเห็นเฉพาะคุณและทีมงาน","Tap the map or drag the pin to the property. The exact position is visible only to you and our team."),
 ("wiz_use_my_location","ใช้ตำแหน่งปัจจุบันของฉัน","Use my current location"),("wiz_loc_denied","ไม่ได้รับอนุญาตใช้ตำแหน่ง","Location permission denied"),
 ("wiz_offers_hint","เปิดได้หลายรูปแบบพร้อมกัน เช่น ขายและให้เช่า ทรัพย์จะมีโอกาสสร้างรายได้เร็วและต่อเนื่องขึ้น","Enable several at once, e.g. sale and rent, to earn faster and more steadily"),
 ("wiz_offer_on","เปิดรูปแบบนี้","Offer this"),("wiz_short_locked","ปิดอยู่ชั่วคราวโดยผู้ดูแลระบบ","Temporarily turned off by an admin"),
 ("wiz_short_warn","⚠️ การให้เช่าที่พักน้อยกว่า 30 วันเข้าข่ายธุรกิจโรงแรม ต้องมีใบอนุญาตหรือเลขรับแจ้ง ข้อเสนอนี้จะแสดงสาธารณะเมื่อทีมงานตรวจใบอนุญาตผ่านแล้วเท่านั้น และคอนโดบางแห่งห้ามเช่ารายวันตามข้อบังคับนิติบุคคล","⚠️ Renting accommodation for under 30 days may count as a hotel business and needs a licence or notification number. This offer goes public only after our team verifies it, and some condo bylaws forbid short stays."),
 ("wiz_media_hint","อย่างน้อย 3 รูป ภาพแรกคือภาพปก ระบบย่อรูป ใส่ลายน้ำ และลบพิกัด GPS ออกจากไฟล์ให้อัตโนมัติ","At least 3 photos. The first is the cover. We resize, watermark and strip GPS data from every file."),
 ("wiz_add_photos","เพิ่มรูป","Add photos"),("wiz_uploading","กำลังอัปโหลด","Uploading"),("wiz_cover","ภาพปก","Cover"),("wiz_set_cover","ตั้งเป็นภาพปก","Set as cover"),
 ("wiz_move_left","เลื่อนไปก่อน","Move earlier"),("wiz_move_right","เลื่อนไปหลัง","Move later"),("wiz_delete_photo","ลบรูป","Delete photo"),
 ("wiz_video_link","ลิงก์วิดีโอ (YouTube / Vimeo)","Video link (YouTube / Vimeo)"),("wiz_tour_link","ลิงก์ทัวร์ 360° (Matterport / Kuula / Momento360 / Roundme)","360° tour link (Matterport / Kuula / Momento360 / Roundme)"),
 ("wiz_add_link","เพิ่มลิงก์","Add link"),("wiz_text_hint","เขียนอย่างน้อยหนึ่งภาษา (แนะนำทั้งไทยและอังกฤษ) AI ช่วยเขียน/แปลจะเปิดในเฟส 6","Write at least one language (both recommended). AI writing and translation arrive in Phase 6."),
 ("wiz_flags","ข้อสังเกตทางกฎหมายสำหรับประกาศนี้","Legal notes for this listing"),("wiz_review_note","เหตุผลที่ทีมงานไม่ผ่านการตรวจ","Why the team did not approve"),
 ("wiz_withdraw","ถอนกลับเป็นร่าง","Withdraw to draft"),("wiz_locked","ประกาศนี้อยู่ระหว่างตรวจ","This listing is under review"),
 ("wiz_private_note","ข้อมูลส่วนตัวของประกาศ — เห็นเฉพาะคุณและทีมงาน","Private to you and our team"),("wiz_none","ไม่ระบุ","Not specified"),
 ("wiz_edit_title","แก้ไขประกาศ","Edit listing")]:
    add(k, th, en)

# ───── หน้าทรัพย์ของฉัน / เจ้าของ ─────
for k, th, en in [
 ("own_title","ทรัพย์ของฉัน","My properties"),("own_desc","ลงประกาศ แก้ไข ส่งตรวจ และติดตามสถานะ","List, edit, submit for review and track status"),
 ("own_new","ลงประกาศใหม่","New listing"),("own_tab_all","ทั้งหมด","All"),("own_tab_live","เผยแพร่อยู่","Live"),("own_tab_draft","ร่าง","Drafts"),("own_tab_pending","รอตรวจ","In review"),("own_tab_trash","ถังขยะ","Trash"),
 ("own_empty","ยังไม่มีประกาศ เริ่มลงประกาศแรกของคุณได้เลย","No listings yet. Create your first one."),("own_empty_trash","ถังขยะว่าง","Trash is empty"),
 ("own_edit","แก้ไข","Edit"),("own_view","ดูหน้าประกาศ","View"),("own_delete","ลบ","Delete"),("own_restore","กู้คืน","Restore"),
 ("own_confirm_delete","ลบประกาศนี้? เก็บไว้ในถังขยะ 90 วัน","Delete this listing? It stays in trash for 90 days"),
 ("own_mark_reserved","จองแล้ว","Mark reserved"),("own_mark_sold","ขายแล้ว","Mark sold"),("own_mark_rented","เช่าแล้ว","Mark rented"),("own_archive","เก็บเข้าคลัง","Archive"),
 ("own_republish","กลับมาเปิดขาย","Reopen"),("own_confirm_avail","ยืนยันว่ายังว่าง","Confirm still available"),("own_confirmed","ยืนยันแล้ว","Confirmed"),
 ("own_last_confirmed","ยืนยันล่าสุด","Last confirmed"),("own_not_allowed","คุณยังลงประกาศไม่ได้","You can't list yet"),("own_become_owner","เพิ่มบทบาท “เจ้าของทรัพย์” ที่หน้าบัญชี","Add the “owner” role in your account"),
 ("own_goto_account","ไปที่หน้าบัญชี","Go to account"),("own_unsaved_title","(ยังไม่ตั้งชื่อ)","(untitled)"),("own_updated","แก้ไขล่าสุด","Updated"),
 ("own_rejected_reason","เหตุผล","Reason"),("own_legal_notes","ข้อสังเกตทางกฎหมาย","Legal notes")]:
    add(k, th, en)

# ───── ค้นหา ─────
for k, th, en in [
 ("s_title","ค้นหาอสังหาริมทรัพย์","Search properties"),("s_q","ทำเล โครงการ หรือชื่อประกาศ","Area, project or title"),("s_mode_buy","ซื้อ","Buy"),("s_mode_rent","เช่า","Rent"),("s_mode_all","ทั้งหมด","All"),
 ("s_type","ประเภททรัพย์","Property type"),("s_any","ทั้งหมด","Any"),("s_source","สภาพทรัพย์","Condition"),("s_province","จังหวัด","Province"),
 ("s_min_price","ราคาต่ำสุด","Min price"),("s_max_price","ราคาสูงสุด","Max price"),("s_beds","ห้องนอนอย่างน้อย","Bedrooms (min)"),("s_sort","เรียงตาม","Sort by"),
 ("s_sort_new","ใหม่ล่าสุด","Newest"),("s_sort_price_asc","ราคาต่ำ → สูง","Price: low → high"),("s_sort_price_desc","ราคาสูง → ต่ำ","Price: high → low"),
 ("s_apply","ใช้ตัวกรอง","Apply filters"),("s_reset","ล้างตัวกรอง","Reset filters"),("s_filters","ตัวกรอง","Filters"),("s_results","รายการ","results"),("s_no_results","ไม่พบทรัพย์ที่ตรงกับเงื่อนไข ลองปรับตัวกรองดู","No properties match. Try adjusting the filters."),
 ("s_view_list","รายการ","List"),("s_view_map","แผนที่","Map"),("s_prev","ก่อนหน้า","Previous"),("s_next_page","ถัดไป","Next"),("s_page","หน้า","Page"),("s_map_note","แสดงเฉพาะทรัพย์ที่มีตำแหน่งบนแผนที่","Showing properties with a map location"),
 ("s_empty_db","ยังไม่มีประกาศที่เผยแพร่ — เป็นคนแรกที่ลงประกาศ!","No published listings yet — be the first to list!")]:
    add(k, th, en)

# ───── หน้าทรัพย์ ─────
for k, th, en in [
 ("d_offers","รูปแบบข้อเสนอ","Offers"),("d_facts","ข้อมูลหลัก","Key facts"),("d_description","รายละเอียด","Description"),("d_amenities","สิ่งอำนวยความสะดวก","Amenities"),
 ("d_location","ทำเลที่ตั้ง","Location"),("d_location_approx","ตำแหน่งโดยประมาณ — ที่อยู่จริงแจ้งเมื่อนัดชม","Approximate location — exact address is shared when you book a viewing"),
 ("d_price_history","ประวัติราคา","Price history"),("d_price_drop","ราคาลดลง","Price drop"),("d_updated","อัปเดตล่าสุด","Last updated"),("d_confirmed","เจ้าของยืนยันว่ายังว่างเมื่อ","Owner confirmed available on"),
 ("d_status_sold","ทรัพย์นี้ขายแล้ว","This property has been sold"),("d_status_rented","ทรัพย์นี้ให้เช่าแล้ว","This property has been rented"),("d_status_reserved","ทรัพย์นี้มีผู้จองแล้ว","This property is reserved"),
 ("d_status_draft","ตัวอย่าง — ประกาศนี้ยังไม่เผยแพร่ (เห็นเฉพาะคุณและทีมงาน)","Preview — this listing is not public (visible only to you and the team)"),
 ("d_contact_title","สนใจทรัพย์นี้?","Interested?"),("d_contact_soon","การนัดชม แชต และการติดต่อเจ้าของจะเปิดใช้ในเฟส 4 ระหว่างนี้บันทึกไว้ในรายการโปรดได้","Viewing requests, chat and contacting the owner open in Phase 4. Meanwhile, save it to favourites."),
 ("d_save","บันทึก","Save"),("d_saved","บันทึกแล้ว","Saved"),("d_share","แชร์","Share"),("d_copied","คัดลอกลิงก์แล้ว","Link copied"),("d_compare","เปรียบเทียบ","Compare"),("d_compare_added","อยู่ในรายการเปรียบเทียบ","In comparison"),
 ("d_login_to_save","เข้าสู่ระบบเพื่อบันทึกรายการโปรด","Sign in to save favourites"),("d_similar","ทรัพย์ใกล้เคียง","Similar properties"),("d_gallery","แกลเลอรี","Gallery"),("d_photos","รูป","photos"),
 ("d_open_gallery","ดูรูปทั้งหมด","View all photos"),("d_close","ปิด","Close"),("d_prev","ก่อนหน้า","Previous"),("d_next","ถัดไป","Next"),("d_video","วิดีโอ","Video"),("d_tour360","ทัวร์ 360°","360° tour"),("d_floorplan","แปลน","Floor plan"),
 ("d_open_link","เปิดในแท็บใหม่","Open in new tab"),("d_disclaimer","ข้อมูลประกาศจัดทำโดยเจ้าของ/นายหน้า ป้ายยืนยันแสดงเมื่อทีมงานตรวจเอกสารแล้วพร้อมวันที่ตรวจ ควรตรวจสอบโฉนดที่สำนักงานที่ดินก่อนทำธุรกรรมเสมอ","Listing information is provided by the owner/agent. Verification badges appear only after our team checks documents, with the date. Always check the title deed at the Land Office before transacting."),
 ("d_rai","ไร่","rai"),("d_ngan","งาน","ngan"),("d_wa","ตร.ว.","sq wah"),("d_sqm","ตร.ม.","sqm"),("d_beds","ห้องนอน","beds"),("d_baths","ห้องน้ำ","baths"),("d_deposit_adv","ประกัน {deposit} เดือน + ล่วงหน้า {advance} เดือน","Deposit {deposit} mo + advance {advance} mo"),
 ("d_min_term_m","เช่าขั้นต่ำ {n} เดือน","Minimum {n} months"),("d_term_days","ระยะเช่า {n} วัน","{n}-day term"),("d_lease_years","เช่า {n} ปี","{n}-year lease"),
 ("d_option_price","ราคาใช้สิทธิ์ซื้อ","Option price"),("d_rent_credit","ค่าเช่าหักราคาซื้อ","Rent credited"),("d_down_paid","เงินดาวน์ที่จ่ายแล้ว","Down payment paid"),("d_remaining","ยอดคงเหลือ","Remaining"),
 ("d_floor_of","ชั้น","Floor"),("d_year_built","สร้างปี","Built"),("d_negotiable","ต่อรองได้","Negotiable"),("d_parking_n","จอดรถ {n} คัน","{n} parking"),("d_facing_n","หันหน้า{dir}","Faces {dir}"),
 ("d_breadcrumb_search","ค้นหา","Search"),("d_not_public","ข้อเสนอเช่าระยะสั้นยังไม่เปิดสาธารณะ — รอทีมงานตรวจใบอนุญาต","The short-stay offer is not public yet — awaiting licence verification")]:
    add(k, th, en)

# ───── รายการโปรด / เปรียบเทียบ ─────
for k, th, en in [
 ("fav_title","รายการโปรดของฉัน","My favourites"),("fav_desc","ทรัพย์ที่คุณบันทึกไว้ และที่ดูล่าสุด","Properties you saved and recently viewed"),("fav_empty","ยังไม่มีรายการโปรด กดรูปหัวใจที่ทรัพย์ที่สนใจ","No favourites yet. Tap the heart on a property you like."),
 ("fav_login","เข้าสู่ระบบเพื่อดูรายการโปรดที่บันทึกไว้","Sign in to see your saved favourites"),("recent_title","ดูล่าสุด","Recently viewed"),("recent_empty","ยังไม่มีทรัพย์ที่ดูล่าสุด","Nothing viewed yet"),("recent_clear","ล้างประวัติการดู","Clear history"),
 ("cmp_title","เปรียบเทียบทรัพย์","Compare properties"),("cmp_desc","เลือกได้สูงสุด 5 รายการ","Up to 5 properties"),("cmp_empty","ยังไม่ได้เลือกทรัพย์เปรียบเทียบ กดปุ่มเปรียบเทียบที่การ์ดหรือหน้าทรัพย์","Nothing selected. Use the compare button on a card or listing."),
 ("cmp_remove","เอาออก","Remove"),("cmp_clear","ล้างทั้งหมด","Clear all"),("cmp_full","เปรียบเทียบได้สูงสุด 5 รายการ","You can compare up to 5"),("cmp_row_price","ราคา","Price"),("cmp_row_type","ประเภท","Type"),("cmp_row_source","สภาพ","Condition"),
 ("cmp_row_place","ทำเล","Location"),("cmp_row_usable","พื้นที่ใช้สอย","Usable area"),("cmp_row_land","เนื้อที่ดิน","Land"),("cmp_row_beds","ห้องนอน","Bedrooms"),("cmp_row_baths","ห้องน้ำ","Bathrooms"),("cmp_row_offers","ข้อเสนอ","Offers"),("cmp_row_psqm","ราคาต่อ ตร.ม.","Price per sqm"),
 ("cmp_feng","คะแนนฮวงจุ้ย (เฟส 3)","Feng shui score (Phase 3)")]:
    add(k, th, en)

# ───── แอดมิน ─────
for k, th, en in [
 ("adm_title","ประกาศทั้งหมด","All listings"),("adm_desc","ตรวจ อนุมัติ ปฏิเสธ ถอด และจัดการประกาศทุกรายการ","Review, approve, reject, unpublish and manage every listing"),
 ("adm_queue","คิวรอตรวจ","Review queue"),("adm_filter_status","สถานะ","Status"),("adm_all","ทั้งหมด","All"),("adm_approve","อนุมัติ/เผยแพร่","Approve & publish"),("adm_reject","ไม่ผ่าน","Reject"),
 ("adm_reject_reason","เหตุผลที่ไม่ผ่าน (แจ้งเจ้าของ)","Reason (shown to the owner)"),("adm_unpublish","ถอดออก (เก็บเข้าคลัง)","Unpublish (archive)"),("adm_purge","ลบถาวร","Delete permanently"),
 ("adm_confirm_purge","ลบถาวร? กู้คืนไม่ได้ รวมถึงรูปทั้งหมด","Delete permanently? This cannot be undone, including all photos"),("adm_license_check","ตรวจใบอนุญาตเช่าระยะสั้น","Short-stay licence check"),
 ("adm_license_ok","ยืนยันว่าถูกต้อง","Mark as verified"),("adm_license_bad","ไม่ผ่าน","Reject"),("adm_owner","เจ้าของ","Owner"),("adm_submitted","ส่งตรวจเมื่อ","Submitted"),("adm_none","ไม่มีรายการ","Nothing here"),
 ("adm_trash","ในถังขยะ","In trash"),("adm_open_editor","เปิดตัวแก้ไข","Open editor"),("adm_legal_title","กฎหมายและค่ากำหนด","Legal limits"),("adm_legal_desc","ตัวเลขที่ระบบใช้ตรวจข้อเสนอ แก้ได้เมื่อกฎหมายเปลี่ยน — ให้ทนายตรวจก่อนใช้เชิงพาณิชย์","Numbers used to check offers. Update when the law changes — have a lawyer review before commercial use."),
 ("adm_rent_cap","เงินประกัน + ค่าเช่าล่วงหน้ารวมไม่เกิน (เดือน)","Deposit + advance cap (months)"),("adm_short_min","เช่าระยะสั้น ต่ำสุด (วัน)","Short stay minimum (days)"),("adm_short_max","เช่าระยะสั้น สูงสุด (วัน, ต่ำกว่า 30)","Short stay maximum (days, under 30)"),
 ("adm_lease_max","เช่าระยะยาวสูงสุด (ปี)","Maximum lease (years)"),("adm_lease_reg","ต้องจดทะเบียนเมื่อเช่าเกิน (ปี)","Registration required above (years)"),("adm_reset_defaults","กลับค่าเริ่มต้น","Reset to defaults"),
 ("navAdminListings","ประกาศทั้งหมด","All listings"),("navAdminLegal","กฎหมายและค่ากำหนด","Legal limits")]:
    add(k, th, en)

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

out = "// สร้างอัตโนมัติจาก scripts/dict-listings.py — อย่าแก้ไฟล์นี้ตรง ๆ\n" + emit("thListings", 1) + "\n\n" + emit("enListings", 2) + "\n"
pathlib.Path("src/lib/i18n/dict-listings.ts").write_text(out, encoding="utf-8")
print(len(T), "keys")
