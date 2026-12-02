# ข้อความของ NSpace Services (เฟส 12) — เรียกจาก scripts/dict-p12.py · แถวสามช่อง (key, ไทย, English) หรือสี่ช่อง (+จีน)
def S(rows):
    for r in rows:
        add(r[0], r[1], r[2], r[3] if len(r) > 3 else "")

# ───────── เมนู · ธง · บทบาท · กฎอัตโนมัติ · ชำระเงิน ─────────
S([
 ("navServices", "บริการ", "Services", "服务"),
 ("navMyServices", "บริการของฉัน", "My services", "我的服务"),
 ("navProviderJobs", "งานของฉัน (ผู้ให้บริการ)", "My jobs (provider)", "我的工作（服务商）"),
 ("navAdminServices", "บริการ (แอดมิน)", "Services (admin)", "服务（管理）"),
 ("flag_services", "ตลาดบริการ (รีโนเวต ภูมิทัศน์ ถมที่ ฯลฯ)", "Services marketplace (renovation, landscaping, land filling…)", "服务市场（翻新、园林、填土等）"),
 ("roleLabel_provider", "ผู้ให้บริการ", "Service provider", "服务商"),
 ("rule_service_followup", "ตามงานบริการ", "Service follow-up", "服务跟进"),
 ("acc12_provider_apply", "สมัครเป็นผู้ให้บริการ", "Apply as a service provider", "申请成为服务商"),
 ("acc12_provider_apply_desc", "รับงานรีโนเวต ภูมิทัศน์ ถมที่ จากลูกค้า NSpace — ส่งใบสมัครและเอกสารให้ทีมตรวจ", "Take renovation, landscaping and land-filling jobs — send your application and documents for review", "承接 NSpace 客户的翻新、园林、填土工作 — 提交申请和文件供审核"),
 ("pay_kind_service", "ค่าบริการ (งวดเงิน)", "Service payment (milestone)", "服务款项（分期）"),
])

# ───────── ข้อผิดพลาด ─────────
S([
 ("err_svc_off", "ฟีเจอร์บริการปิดอยู่ชั่วคราว", "Services are switched off for now"),
 ("err_svc_notfound", "ไม่พบใบงานนี้", "This job was not found"),
 ("err_svc_state", "สถานะของใบงานเปลี่ยนไปแล้ว กรุณารีเฟรชหน้านี้", "The job status has changed — please refresh"),
 ("err_svc_unavailable", "บริการนี้ยังไม่เปิดรับคำขอ", "This service is not open for requests yet"),
 ("err_svc_numbers", "ตัวเลขไม่ถูกต้อง (ขนาดพื้นที่ งบประมาณ หรือจำนวนวัน/เงิน)", "Invalid numbers (area, budget, days or amount)"),
 ("err_svc_date", "วันที่ไม่ถูกต้อง", "Invalid date"),
 ("err_svc_too_many", "ทำรายการนี้ได้ไม่เกินจำนวนที่กำหนดแล้ว", "You have reached the limit for this"),
 ("err_svc_too_early", "ยังไม่ถึงวันเริ่มงานที่ตกลงกัน", "The agreed start date has not arrived yet"),
 ("err_svc_sign_name", "กรุณาพิมพ์ชื่อ-นามสกุลเพื่อลงนาม", "Please type your full name to sign"),
 ("err_svc_quote_invalid", "ใบเสนอราคาไม่ครบหรือไม่ถูกต้อง (รายการ แผนงาน รวม 100% และวันเริ่ม)", "The quote is incomplete or invalid (items, phases totalling 100%, start date)"),
 ("err_svc_split", "งวดเงินไม่ถูกต้อง: รวมต้อง 100% มัดจำไม่เกิน 50% และเงินประกันผลงานไม่ต่ำกว่าค่าของบริการนี้", "Invalid payment split: must total 100%, deposit at most 50%, retention not below this service's minimum"),
 ("err_svc_provider_fields", "กรุณาเลือกบริการและจังหวัดที่รับงานอย่างน้อยอย่างละ 1", "Please choose at least one service and one province"),
 ("err_svc_provider_exists", "คุณสมัครเป็นผู้ให้บริการไว้แล้ว", "You have already applied as a provider"),
 ("err_svc_provider_unfit", "ผู้ให้บริการรายนี้ไม่เหมาะกับใบงาน (ยังไม่อนุมัติ ไม่รับบริการนี้ หรือไม่ครอบคลุมจังหวัด)", "This provider does not fit the job (not approved, does not offer this service or area)"),
 ("err_svc_license_needed", "บริการนี้ต้องใช้ใบอนุญาต แต่ผู้ให้บริการยังไม่มีใบอนุญาตที่ตรวจแล้ว/ยังไม่หมดอายุ", "This service needs a licence and the provider has no verified, unexpired licence"),
 ("err_svc_creds_needed", "ต้องตรวจเอกสารยืนยันตัวตน/ทะเบียนนิติบุคคลอย่างน้อย 1 รายการก่อนอนุมัติ", "Verify at least one identity or company document before approving"),
 ("err_svc_progress", "ความคืบหน้าต้องอยู่ระหว่าง 0–100%", "Progress must be between 0 and 100%"),
 ("err_svc_progress_down", "ความคืบหน้าถอยหลังไม่ได้ (ต้องไม่ต่ำกว่าที่รายงานไว้แล้ว)", "Progress cannot go backwards"),
 ("err_svc_photos_min", "ต้องมีรูปหน้างานอย่างน้อยตามขั้นต่ำของบริการนี้ก่อนส่งรายงาน", "Add at least the minimum number of site photos before sending the report"),
 ("err_svc_not_complete", "ส่งตรวจรับได้เมื่อความคืบหน้า 100% และทุกขั้นงานเสร็จ", "You can hand over only at 100% with every phase done"),
 ("err_svc_inspect_incomplete", "ยังตรวจรับไม่ครบ/ยังไม่ผ่านรอบตรวจล่าสุด", "The inspection is incomplete or the latest round has not passed"),
 ("err_svc_defects_open", "ยังมีงานแก้ที่ค้างอยู่", "There are still open fixes"),
 ("err_svc_warranty_over", "หมดช่วงรับประกันแล้ว", "The warranty period has ended"),
 ("err_svc_ratings", "กรุณาให้คะแนนครบทุกหัวข้อ (1–5)", "Please rate every item (1–5)"),
 ("err_svc_review_exists", "คุณรีวิวใบงานนี้แล้ว", "You have already reviewed this job"),
 ("err_svc_change_credit", "ยอดงานลดมากเกินกว่างวดที่ยังไม่ชำระจะหักได้", "The reduction is more than the unpaid instalments can absorb"),
 ("err_svc_amount", "ยอดงวดเงินไม่ถูกต้อง", "Invalid instalment amount"),
])

# ───────── การแจ้งเตือน (nt_) ─────────
S([
 ("nt_svc_new_request", "มีคำขอบริการใหม่", "New service request"),
 ("nt_svc_matched", "มีงานใหม่ส่งถึงคุณ", "A new job was assigned to you"),
 ("nt_svc_matched_customer", "จับคู่ผู้ให้บริการให้งานของคุณแล้ว", "A provider was matched to your job"),
 ("nt_svc_survey", "นัดสำรวจหน้างานแล้ว", "Site survey scheduled"),
 ("nt_svc_declined", "ผู้ให้บริการปฏิเสธงาน — ต้องจับคู่ใหม่", "Provider declined — please rematch"),
 ("nt_svc_quote_ready", "มีใบเสนอราคารอคุณตรวจ", "A quote is ready for you"),
 ("nt_svc_quote_revision", "ลูกค้าขอให้แก้ใบเสนอราคา", "The customer asked for a quote revision"),
 ("nt_svc_quote_accepted", "ลูกค้าอนุมัติใบเสนอราคาและเซ็นสัญญาแล้ว", "Quote approved and contract signed"),
 ("nt_svc_payment_due", "ถึงกำหนดชำระงวดเงิน", "A payment is due"),
 ("nt_svc_paid", "ลูกค้าชำระงวดเงินแล้ว", "The customer's payment was approved"),
 ("nt_svc_started", "ผู้ให้บริการเริ่มงานแล้ว", "Work has started"),
 ("nt_svc_log_posted", "มีรายงานความคืบหน้าวันนี้", "New daily progress report"),
 ("nt_svc_log_missing", "วันนี้ยังไม่ได้ส่งรายงานความคืบหน้า", "You have not sent today's progress report"),
 ("nt_svc_log_missing_staff", "งานที่ขาดรายงานรายวัน", "A job is missing daily reports"),
 ("nt_svc_delay", "แจ้งเหตุล่าช้า", "A delay was reported"),
 ("nt_svc_comment", "มีข้อความใหม่ในใบงาน", "New message on the job"),
 ("nt_svc_change_proposed", "มีข้อเสนองานเพิ่ม-ลด รอคุณอนุมัติ", "A change request awaits your approval"),
 ("nt_svc_change_decided", "ลูกค้าตัดสินข้อเสนองานเพิ่ม-ลดแล้ว", "The customer decided on your change request"),
 ("nt_svc_ready", "งานเสร็จแล้ว รอคุณตรวจรับ", "Work is complete — please inspect"),
 ("nt_svc_reinspect", "แก้งานแล้ว รอคุณตรวจซ้ำ", "Fixes done — please re-inspect"),
 ("nt_svc_rework", "ลูกค้าส่งงานกลับให้แก้", "The customer sent items back for fixing"),
 ("nt_svc_inspection_passed", "ลูกค้าตรวจรับผ่านแล้ว", "The inspection passed"),
 ("nt_svc_accepted", "ลูกค้ารับมอบงานแล้ว", "The work was accepted"),
 ("nt_svc_accepted_by_coordinator", "ผู้ประสานงานรับมอบงานแทนหลังรอตรวจรับเกินกำหนด", "A coordinator accepted the work after the inspection window passed"),
 ("nt_svc_warranty_started", "เริ่มช่วงรับประกันแล้ว", "The warranty period has started"),
 ("nt_svc_warranty_claim", "มีการแจ้งปัญหาในช่วงรับประกัน", "A warranty claim was opened"),
 ("nt_svc_claim_update", "อัปเดตการแจ้งปัญหาในประกัน", "Update on your warranty claim"),
 ("nt_svc_silent_remind", "อย่าลืมตรวจรับงานของคุณ", "Please remember to inspect your job"),
 ("nt_svc_silent_escalate", "ลูกค้าเงียบหลังงานเสร็จเกินกำหนด — รอผู้ประสานงานตัดสิน", "Customer silent past the deadline — coordinator decision needed"),
 ("nt_svc_escalated", "งานแก้เกินรอบที่กำหนด — ควรไกล่เกลี่ย", "Too many rework rounds — please mediate"),
 ("nt_svc_dispute", "มีข้อพิพาทในใบงาน", "A dispute was opened"),
 ("nt_svc_dispute_resolved", "ข้อพิพาทได้รับการตัดสินแล้ว", "The dispute was resolved"),
 ("nt_svc_cancelled", "ใบงานถูกยกเลิก", "The job was cancelled"),
 ("nt_svc_closed", "ใบงานปิดแล้ว (หมดช่วงรับประกัน)", "The job is closed (warranty ended)"),
 ("nt_svc_provider_apply", "มีผู้สมัครเป็นผู้ให้บริการ", "A provider application arrived"),
 ("nt_svc_provider_approved", "คุณได้รับอนุมัติเป็นผู้ให้บริการแล้ว", "You were approved as a provider"),
 ("nt_svc_provider_rejected", "ใบสมัครผู้ให้บริการยังไม่ผ่าน", "Your provider application was not approved"),
 ("nt_svc_cred_uploaded", "มีเอกสารผู้ให้บริการรอตรวจ", "A provider document awaits review"),
 ("nt_svc_cred_verified", "เอกสารของคุณผ่านการตรวจแล้ว", "Your document was verified"),
 ("nt_svc_cred_rejected", "เอกสารของคุณยังไม่ผ่าน", "Your document was not accepted"),
])

# ───────── สถานะ · ขั้นตอน · ป้าย ─────────
STATUS = {
 "requested": ("ส่งคำขอแล้ว", "Requested"), "matched": ("จับคู่ผู้ให้บริการแล้ว", "Matched"), "survey": ("นัดสำรวจหน้างาน", "Site survey"), "quoted": ("รอตรวจใบเสนอราคา", "Quote ready"),
 "awaiting_deposit": ("รอชำระมัดจำ", "Awaiting deposit"), "scheduled": ("นัดวันเริ่มงาน", "Scheduled"), "in_progress": ("กำลังทำงาน", "In progress"), "paused": ("พักงานชั่วคราว", "Paused"),
 "ready_for_inspection": ("งานเสร็จ รอตรวจรับ", "Ready for inspection"), "rework": ("แก้ไขตามที่ตรวจ", "Rework"), "accepted": ("รับมอบงานแล้ว", "Accepted"), "awaiting_retention": ("รอชำระเงินประกันผลงาน", "Awaiting retention payment"),
 "warranty": ("ช่วงรับประกัน", "Under warranty"), "closed": ("ปิดงาน", "Closed"), "cancelled": ("ยกเลิก", "Cancelled"), "disputed": ("อยู่ระหว่างไกล่เกลี่ย", "In dispute"),
}
S([(f"s12_st_{k}", v[0], v[1]) for k, v in STATUS.items()])
S([
 ("s12_stepper", "ขั้นตอนของใบงาน", "Job steps"),
 ("s12_step_requested", "ส่งคำขอ", "Request"), ("s12_step_survey", "สำรวจ", "Survey"), ("s12_step_quoted", "เสนอราคา", "Quote"), ("s12_step_scheduled", "นัดเริ่มงาน", "Schedule"),
 ("s12_step_in_progress", "ทำงาน", "Work"), ("s12_step_ready_for_inspection", "ตรวจรับ", "Inspect"), ("s12_step_accepted", "รับมอบ", "Accept"), ("s12_step_warranty", "ประกัน", "Warranty"),
 ("s12_ms_deposit", "มัดจำ", "Deposit"), ("s12_ms_progress", "งวดระหว่างทาง", "Progress payment"), ("s12_ms_handover", "งวดส่งมอบ", "Handover payment"), ("s12_ms_retention", "เงินประกันผลงาน", "Retention"), ("s12_ms_extra", "งานเพิ่ม", "Extra work"),
 ("s12_msst_planned", "ยังไม่ถึงกำหนด", "Not due yet"), ("s12_msst_due", "ถึงกำหนดชำระ", "Due"), ("s12_msst_paid", "ชำระแล้ว", "Paid"), ("s12_msst_cancelled", "ยกเลิก", "Cancelled"),
 ("s12_chgst_proposed", "รออนุมัติ", "Awaiting approval"), ("s12_chgst_approved", "อนุมัติแล้ว", "Approved"), ("s12_chgst_rejected", "ไม่อนุมัติ", "Rejected"), ("s12_chgst_cancelled", "ยกเลิก", "Cancelled"),
 ("s12_dfst_open", "รอแก้", "To fix"), ("s12_dfst_fixed", "แก้แล้ว รอตรวจซ้ำ", "Fixed — re-inspect"), ("s12_dfst_verified", "ตรวจผ่านแล้ว", "Verified"),
 ("s12_clst_open", "รอดำเนินการ", "Open"), ("s12_clst_in_progress", "กำลังแก้", "In progress"), ("s12_clst_resolved", "แก้แล้ว", "Resolved"), ("s12_clst_rejected", "ไม่รับเคลม", "Rejected"),
 ("s12_dispst_open", "กำลังไกล่เกลี่ย", "Open"), ("s12_dispst_resolved", "ตัดสินแล้ว", "Resolved"),
 ("s12_delay_weather", "สภาพอากาศ", "Weather"), ("s12_delay_material", "วัสดุ/ของล่าช้า", "Materials"), ("s12_delay_customer", "รอลูกค้า", "Waiting on customer"), ("s12_delay_extra", "พบงานเพิ่ม", "Extra work found"), ("s12_delay_other", "อื่นๆ", "Other"),
 ("s12_role_customer", "ลูกค้า", "Customer"), ("s12_role_provider", "ผู้ให้บริการ", "Provider"), ("s12_role_staff", "ผู้ประสานงาน NSpace", "NSpace coordinator"),
 ("s12_late", "ช้ากว่าแผน", "Behind plan"), ("s12_needs_coordinator", "รอผู้ประสานงานตัดสิน", "Coordinator needed"), ("s12_house", "ทีม NSpace", "NSpace team"),
 ("s12_days", "วัน", "days"), ("s12_paid", "ชำระแล้ว", "paid"), ("s12_due", "กำหนด", "Due"), ("s12_progress", "ความคืบหน้า", "Progress"),
 ("s12_open", "เปิดให้บริการ", "Open"), ("s12_coming_soon", "เร็วๆ นี้", "Coming soon"), ("s12_active", "เปิด", "On"), ("s12_inactive", "ปิด", "Off"),
 ("s12_save", "บันทึก", "Save"), ("s12_send", "ส่ง", "Send"), ("s12_add", "เพิ่ม", "Add"), ("s12_back", "ย้อนกลับ", "Back"), ("s12_remove", "ลบ", "Remove"),
 ("s12_approve", "อนุมัติ", "Approve"), ("s12_reject", "ไม่อนุมัติ", "Reject"), ("s12_suspend", "ระงับ", "Suspend"),
])

# ───────── แคตตาล็อก + ขอบริการ ─────────
S([
 ("s12_catalog_title", "บริการสำหรับทรัพย์ของคุณ", "Services for your property", "为您的房产提供的服务"),
 ("s12_catalog_desc", "ตรวจ ปรับปรุง ก่อสร้าง และดูแลต่อเนื่อง — เลือกบริการ จ่ายเงิน และติดตามความคืบหน้าพร้อมรูปรายวันได้ในที่เดียว", "Inspect, renovate, build and maintain — choose a service, pay and follow daily progress with photos in one place", "检查、翻新、施工与持续维护 — 在一处选择服务、付款并查看每日带照片的进度"),
 ("s12_catalog_note", "ราคาและเงื่อนไขของแต่ละงานตกลงกันตามใบเสนอราคาจริง · ข้อมูลในหน้านี้เป็นข้อมูลเบื้องต้น ไม่ใช่คำปรึกษากฎหมายหรือวิศวกรรม", "Prices and terms follow each job's real quote · This page is general information, not legal or engineering advice", ""),
 ("s12_how_title", "ขั้นตอนใช้บริการ", "How it works", ""),
 ("s12_how_1", "เลือกบริการและส่งคำขอ (ยังไม่เสียเงิน)", "Pick a service and send a request (no charge yet)", ""),
 ("s12_how_2", "ทีมสำรวจหน้างานและเสนอราคา", "A team surveys and sends a quote", ""),
 ("s12_how_3", "อนุมัติ เซ็นสัญญา และชำระงวดแรก", "Approve, sign and pay the first instalment", ""),
 ("s12_how_4", "ติดตามรายวัน ตรวจรับ และรับประกัน", "Follow daily, inspect and enjoy the warranty", ""),
 ("s12_group_1", "ตรวจและตัดสินใจก่อนซื้อ/เช่า", "Inspect before you buy or rent", "购买/租赁前检查"),
 ("s12_group_2", "ซื้อ-ขาย-โอน", "Buy, sell and transfer", "买卖与过户"),
 ("s12_group_3", "ปรับปรุงและก่อสร้าง", "Renovate and build", "翻新与施工"),
 ("s12_group_4", "ย้ายเข้าอยู่", "Moving in", "入住"),
 ("s12_group_5", "ดูแลต่อเนื่อง", "Ongoing care", "持续维护"),
 ("s12_group_6", "สำหรับเจ้าของ/นายหน้า", "For owners and agents", "业主/中介"),
 ("s12_flow_report", "บริการรายงาน", "Report service", ""), ("s12_flow_project", "โปรเจกต์ (ประเมิน → สัญญา → ติดตามรายวัน → ตรวจรับ)", "Project (quote → contract → daily tracking → acceptance)", ""),
 ("s12_flow_recurring", "บริการต่อเนื่อง", "Recurring service", ""), ("s12_flow_once", "ครั้งเดียวตามนัด", "One-off visit", ""), ("s12_flow_referral", "ส่งต่อพันธมิตร", "Partner referral", ""),
 ("s12_coming_soon_detail", "บริการนี้ยังไม่เปิดรับคำขอ — เรากำลังหาผู้ให้บริการและกำลังเตรียมระบบ ติดตามได้เร็วๆ นี้", "This service is not open yet — we are lining up providers and preparing the flow. Coming soon.", ""),
 ("s12_req_heading", "ส่งคำขอบริการ", "Send a service request", ""),
 ("s12_req_title", "ชื่องาน", "Job title", ""), ("s12_req_title_hint", "เช่น รีโนเวตห้องน้ำและทาสีคอนโด", "e.g. Renovate bathroom and repaint the condo", ""),
 ("s12_req_desc", "รายละเอียดงานที่ต้องการ", "What you need done", ""), ("s12_req_address", "ที่อยู่/ชื่อโครงการ", "Address / project name", ""), ("s12_req_province", "จังหวัด", "Province", ""),
 ("s12_req_area", "ขนาดพื้นที่ (ตร.ม.)", "Area (sqm)", ""), ("s12_req_date", "อยากให้เสร็จภายในวันที่", "Wanted by", ""),
 ("s12_req_budget_min", "งบประมาณขั้นต่ำ (บาท)", "Budget from (THB)", ""), ("s12_req_budget_max", "งบประมาณสูงสุด (บาท)", "Budget up to (THB)", ""),
 ("s12_req_no_charge", "ส่งคำขอยังไม่เสียเงิน — ทีมจะสำรวจหน้างานและส่งใบเสนอราคาแยกรายการให้คุณตรวจก่อนตัดสินใจ", "Sending a request costs nothing — a team will survey and send an itemised quote for you to review first", ""),
 ("s12_req_submit", "ส่งคำขอ", "Send request", ""), ("s12_login_to_request", "เข้าสู่ระบบเพื่อส่งคำขอ", "Sign in to send a request", ""),
 ("s12_how_it_works", "ขั้นตอนของบริการนี้", "How this service works", ""),
 ("s12_flowstep_1", "ส่งคำขอ — ฟรี ยังไม่เสียเงิน", "Send a request — free, no charge", ""), ("s12_flowstep_2", "ทีมนัดสำรวจหน้างาน", "A team surveys the site", ""), ("s12_flowstep_3", "ได้ใบเสนอราคาแยกรายการ + ระยะเวลา", "Receive an itemised quote and schedule", ""),
 ("s12_flowstep_4", "อนุมัติ เซ็นสัญญา ชำระงวดแรก", "Approve, sign and pay the first instalment", ""), ("s12_flowstep_5", "ติดตามรายงานและรูปรายวัน", "Follow daily reports and photos", ""), ("s12_flowstep_6", "ตรวจรับตามเช็กลิสต์ แล้วเข้าช่วงรับประกัน", "Inspect against the checklist, then warranty", ""),
 ("s12_terms_title", "เงื่อนไขหลัก (ตั้งต้น)", "Key terms (default)", ""), ("s12_term_deposit", "มัดจำ", "Deposit", ""), ("s12_term_warranty", "รับประกัน", "Warranty", ""), ("s12_term_daily", "รายงานรายวัน อย่างน้อย", "Daily report with at least", ""), ("s12_photos_per_day", "รูปต่อวัน", "photos a day", ""),
 ("s12_terms_note", "ค่าตั้งต้นของบริการ — ใบเสนอราคาจริงอาจปรับในกรอบที่ระบบกำหนด · แม่แบบสัญญา/ระยะประกันรอทนายและวิศวกรตรวจก่อนใช้จริง", "Service defaults — a real quote may adjust within system limits · contract template and warranty terms await lawyer/engineer review", ""),
 ("s12_phases_title", "ขั้นงานตามแม่แบบ", "Template phases", ""), ("s12_checklist_title", "เช็กลิสต์ตรวจรับ", "Acceptance checklist", ""),
])

# ───────── ลูกค้า: รายการ + ใบงาน ─────────
S([
 ("s12_my_title", "บริการของฉัน", "My services", ""), ("s12_my_desc", "ติดตามความคืบหน้า ชำระงวดเงิน และตรวจรับงานได้ที่นี่", "Follow progress, pay instalments and accept work here", ""),
 ("s12_kpi_active", "กำลังดำเนินการ", "In progress", ""), ("s12_kpi_waiting", "รอคุณดำเนินการ", "Waiting on you", ""), ("s12_kpi_done", "เสร็จแล้ว", "Completed", ""),
 ("s12_choose_service", "เลือกบริการ", "Choose a service", ""), ("s12_my_empty", "ยังไม่มีใบงาน — เลือกบริการเพื่อเริ่มต้น", "No jobs yet — pick a service to start", ""), ("s12_pay_due", "ถึงกำหนดชำระ", "Payment due", ""),
 ("s12_f_customer", "ลูกค้า", "Customer", ""), ("s12_f_provider", "ผู้ให้บริการ", "Provider", ""), ("s12_f_pending_match", "กำลังจับคู่ผู้ให้บริการ", "Matching a provider", ""), ("s12_f_address", "สถานที่", "Location", ""),
 ("s12_f_survey", "นัดสำรวจ", "Survey", ""), ("s12_f_period", "ช่วงทำงาน", "Work period", ""), ("s12_f_total", "ยอดรวม", "Total", ""), ("s12_f_warranty_until", "รับประกันถึง", "Warranty until", ""), ("s12_f_desired", "ต้องการให้เสร็จ", "Wanted by", ""),
 ("s12_request_photos", "รูป/แปลนที่แนบมากับคำขอ", "Photos attached to the request", ""),
 ("s12_next_title", "ตอนนี้ต้องทำอะไร", "What happens next", ""),
 ("s12_missing_log", "ยังไม่มีรายงานความคืบหน้าของวันที่ {dates} — ระบบแจ้งเตือนทีมและผู้ประสานงานแล้ว", "No progress report yet for {dates} — the team and coordinator have been alerted", ""),
 ("s12_progress_title", "ความคืบหน้าและรายงานรายวัน", "Progress and daily reports", ""),
 ("s12_chart_title", "ความคืบหน้าจริง {actual}% · ตามแผน {planned}%", "Actual progress {actual}% · planned {planned}%", ""), ("s12_chart_plan", "ตามแผน", "Planned", ""), ("s12_chart_actual", "จริง", "Actual", ""),
 ("s12_no_logs", "ยังไม่มีรายงาน — รายงานจะปรากฏที่นี่ทุกวันทำงานพร้อมรูป", "No reports yet — daily reports with photos will appear here", ""),
 ("s12_log_photos_label", "รูปหน้างาน", "Site photos", ""), ("s12_comment_log_open", "ถามหรือแจ้งเรื่องนี้", "Ask or comment on this report", ""),
 ("s12_comment_on_log", "ข้อความถึงทีม เกี่ยวกับรายงานนี้", "Message about this report", ""), ("s12_comment_ph", "พิมพ์ข้อความ…", "Type a message…", ""),
 ("s12_contacts_hidden", "ก่อนเซ็นสัญญา ระบบซ่อนเบอร์โทร/ไลน์/ลิงก์ในข้อความ เพื่อความปลอดภัยของทั้งสองฝ่าย", "Before the contract is signed, phone numbers, LINE ids and links are hidden for both sides' protection", ""),
 ("s12_masked_note", "ข้อความถูกส่งแล้ว แต่ช่องทางติดต่อถูกซ่อน", "Sent — contact details were hidden", ""), ("s12_masked_flag", "ซ่อนช่องทางติดต่อ", "Contact details hidden", ""),
 ("s12_thread_title", "ข้อความในใบงาน", "Job messages", ""), ("s12_thread_empty", "ยังไม่มีข้อความ", "No messages yet", ""),
 ("s12_cancel_order", "ยกเลิกใบงาน", "Cancel this job", ""), ("s12_cancel_reason", "เหตุผล (ไม่บังคับ)", "Reason (optional)", ""), ("s12_cancel_confirm", "ยืนยันยกเลิก", "Confirm cancel", ""),
 ("s12_add_photos", "เพิ่มรูป / ถ่ายรูป", "Add / take photos", ""), ("s12_remove_photo", "ลบรูปนี้", "Remove this photo", ""),
])

# ───────── ใบเสนอราคา + สัญญา ─────────
S([
 ("s12_quote_title", "ใบเสนอราคา", "Quote", ""), ("s12_q_items", "รายการงาน (แยกรายการ)", "Line items", ""), ("s12_q_desc", "รายการ", "Item", ""), ("s12_q_qty", "จำนวน", "Qty", ""), ("s12_q_unit", "หน่วย", "Unit", ""), ("s12_q_price", "ราคาต่อหน่วย", "Unit price", ""), ("s12_q_total", "รวม", "Total", ""),
 ("s12_q_add_row", "เพิ่มรายการ", "Add item", ""), ("s12_q_phases", "แผนงานรายขั้น", "Work phases", ""), ("s12_q_phases_hint", "น้ำหนักรวมต้อง 100% — ใช้คำนวณความคืบหน้าตามแผน · ระบุจำนวนวันของแต่ละขั้น", "Weights must total 100% — used for planned progress · enter the days each phase takes", ""),
 ("s12_q_phase_title", "ชื่อขั้นงาน", "Phase", ""), ("s12_q_weight", "น้ำหนัก %", "Weight %", ""), ("s12_q_days", "จำนวนวัน", "Days", ""), ("s12_q_add_phase", "เพิ่มขั้นงาน", "Add phase", ""),
 ("s12_q_wsum", "น้ำหนักรวม {w}% · รวม {d} วัน", "Weights total {w}% · {d} days in all", ""),
 ("s12_q_split", "งวดเงิน", "Payment split", ""), ("s12_q_split_hint", "รวม 100% · มัดจำไม่เกิน {max}% · เงินประกันผลงานไม่ต่ำกว่า {ret}%", "Total 100% · deposit up to {max}% · retention at least {ret}%", ""), ("s12_q_split_bad", "งวดเงินต้องรวมเป็น 100%", "The split must total 100%", ""),
 ("s12_q_start", "วันเริ่มงานที่เสนอ", "Proposed start date", ""), ("s12_q_note", "หมายเหตุถึงลูกค้า", "Note to the customer", ""), ("s12_q_submit", "ส่งใบเสนอราคา", "Send quote", ""),
 ("s12_q_summary", "ใช้เวลา {days} วัน เริ่ม {start}", "Takes {days} days, starting {start}", ""),
 ("s12_quote_form_title", "ทำใบเสนอราคา", "Prepare the quote", ""), ("s12_survey_title", "นัดสำรวจหน้างาน", "Site survey", ""), ("s12_survey_at", "วัน-เวลาที่จะไปสำรวจ", "Survey date and time", ""), ("s12_survey_save", "บันทึกนัดสำรวจ", "Save survey time", ""), ("s12_decline", "ไม่รับงานนี้", "Decline this job", ""),
 ("s12_contract_title", "สัญญาจ้างบริการ", "Service contract", ""), ("s12_contract_read", "อ่านสัญญา", "Read the contract", ""), ("s12_contract_note", "เนื้อสัญญาจะถูกล็อกด้วยรหัส SHA-256 เมื่อคุณลงนาม แก้ไขภายหลังไม่ได้", "The contract text is locked with a SHA-256 hash when you sign — it cannot be changed afterwards", ""),
 ("s12_contract_signed", "ลงนามโดย {name} เมื่อ {at}", "Signed by {name} on {at}", ""), ("s12_handover_signed", "รับมอบงานโดย {name} เมื่อ {at}", "Work accepted by {name} on {at}", ""),
 ("s12_agree", "ฉันได้อ่านใบเสนอราคาและสัญญาแล้ว และตกลงตามเงื่อนไข", "I have read the quote and contract and agree to the terms", ""), ("s12_sign_name", "พิมพ์ชื่อ-นามสกุลเพื่อลงนาม", "Type your full name to sign", ""), ("s12_sign_hint", "การพิมพ์ชื่อมีผลเป็นการลงนามอิเล็กทรอนิกส์ในระบบนี้", "Typing your name acts as an electronic signature in this system", ""),
 ("s12_accept_sign", "อนุมัติและลงนาม", "Approve and sign", ""), ("s12_ask_revision", "ขอให้แก้ใบเสนอราคา", "Ask for a revision", ""), ("s12_revision_note", "อยากให้แก้อะไร", "What should change?", ""),
 ("s12_ctr_title", "สัญญาจ้างบริการ NSpace", "NSpace service contract", ""), ("s12_ctr_draft", "(แม่แบบตั้งต้น — รอทนายตรวจก่อนใช้จริง)", "(Starter template — awaiting lawyer review before real use)", ""),
 ("s12_ctr_parties", "คู่สัญญา", "Parties", ""), ("s12_ctr_parties_body", "ผู้ว่าจ้าง = ลูกค้าตามที่ลงนาม · ผู้ให้บริการ = NSpace ซึ่งอาจให้ผู้รับเหมาช่วงในเครือข่ายที่ผ่านการตรวจสอบเป็นผู้ทำงาน โดย NSpace รับผิดชอบคุณภาพและการรับประกันต่อผู้ว่าจ้าง", "Client = the customer who signs · Provider = NSpace, which may use vetted subcontractors from its network while remaining responsible to the client for quality and warranty", ""),
 ("s12_ctr_scope", "ขอบเขตงาน", "Scope of work", ""), ("s12_ctr_price", "ราคารวม", "Total price", ""), ("s12_ctr_schedule", "กำหนดเวลา", "Schedule", ""), ("s12_ctr_schedule_body", "เริ่ม {start} คาดว่าเสร็จ {end} (ประมาณ {days} วัน)", "Start {start}, expected finish {end} (about {days} days)", ""),
 ("s12_ctr_daily", "ผู้ให้บริการรายงานความคืบหน้าพร้อมรูปหน้างานทุกวันทำงาน ลูกค้าตรวจดูและสอบถามได้ในระบบ", "The provider reports progress with site photos every working day; the client can review and ask questions in the system", ""),
 ("s12_ctr_accept", "เมื่องานเสร็จ ลูกค้าตรวจรับตามเช็กลิสต์ในระบบ ข้อที่ไม่ผ่านต้องแก้และตรวจซ้ำ หากลูกค้าไม่ตอบภายใน 7 วัน ระบบเตือนและส่งผู้ประสานงานตัดสิน", "When work is done the client inspects it against the in-app checklist; failed items are fixed and re-inspected. If the client is silent for 7 days the system reminds them and a coordinator decides", ""),
 ("s12_ctr_warranty", "รับประกันงาน {days} วันนับจากวันรับมอบ ผู้ให้บริการแก้ไขข้อบกพร่องจากฝีมือโดยไม่คิดค่าใช้จ่ายเพิ่ม", "Warranty of {days} days from handover; defects from workmanship are fixed free of charge", ""),
 ("s12_ctr_change", "งานเพิ่ม-ลดหรือเลื่อนกำหนดต้องได้รับอนุมัติจากลูกค้าในระบบก่อนจึงมีผล", "Additions, reductions or schedule changes take effect only after the client approves them in the system", ""),
 ("s12_ctr_cancel", "ลูกค้ายกเลิกได้ก่อนชำระมัดจำ หลังจากนั้นการยกเลิกหรือข้อพิพาทให้ผู้ประสานงาน NSpace ไกล่เกลี่ยตามหลักฐานในระบบ", "The client may cancel before paying the deposit; after that, cancellations and disputes are mediated by an NSpace coordinator using the evidence in the system", ""),
 ("s12_ctr_role", "การชำระเงินทำผ่านบัญชีของ NSpace ตามงวดข้างต้น เงินส่วนเงินประกันผลงานชำระหลังตรวจรับผ่าน", "Payments go through NSpace's account in the instalments above; the retention part is paid after acceptance", ""), ("s12_ctr_note", "หมายเหตุของผู้ให้บริการ", "Provider's note", ""),
])

# ───────── งวดเงิน · ชำระ ─────────
S([
 ("s12_ms_title", "งวดเงินและการชำระ", "Payments", ""), ("s12_ms_retention_hint", "ชำระหลังตรวจรับผ่าน — คุณยังไม่ต้องจ่ายจนกว่างานผ่าน", "Paid after the work passes inspection — nothing due until then", ""),
 ("s12_ms_note", "ชำระผ่าน PromptPay แล้วอัปโหลดสลิป — เจ้าหน้าที่ตรวจแล้วจึงถือว่าชำระ · ยอดทุกงวดอยู่ในสัญญาที่ลงนามแล้ว", "Pay by PromptPay and upload the slip — it counts once staff verify it · every instalment is in the signed contract", ""),
 ("s12_pay_now", "ชำระงวดนี้", "Pay this instalment", ""), ("s12_view_payment", "ดูรายการชำระ", "View payment", ""),
])

# ───────── ผู้ให้บริการ ─────────
S([
 ("s12_prov_home_title", "งานของผู้ให้บริการ", "Provider jobs", ""), ("s12_prov_intro", "รับงานรีโนเวต ภูมิทัศน์ ถมที่ และอื่นๆ จากลูกค้า NSpace — สมัครและส่งเอกสารให้ทีมตรวจ", "Take renovation, landscaping and land-filling jobs from NSpace customers — apply and send your documents for review", ""),
 ("s12_prov_apply_cta", "สมัครเป็นผู้ให้บริการ", "Apply as a provider", ""), ("s12_prov_apply_title", "สมัครผู้ให้บริการ", "Provider application", ""), ("s12_prov_apply_desc", "บอกว่าคุณรับงานอะไร ที่จังหวัดไหน แล้วอัปโหลดเอกสารให้ทีม NSpace ตรวจ (บัตร/ทะเบียนนิติบุคคล/ใบอนุญาต/ประกันภัย)", "Tell us what you do and where, then upload documents for NSpace to verify (ID / company registration / licences / insurance)", ""),
 ("s12_prov_name", "ชื่อบริษัท/ทีม", "Company / team name", ""), ("s12_prov_kind", "ประเภท", "Type", ""), ("s12_prov_kind_company", "บริษัท/ห้างหุ้นส่วน", "Company", ""), ("s12_prov_kind_team", "ทีมช่าง", "Crew", ""), ("s12_prov_kind_individual", "บุคคลธรรมดา", "Individual", ""),
 ("s12_prov_services", "บริการที่รับ", "Services you offer", ""), ("s12_prov_provinces", "จังหวัดที่รับงาน", "Provinces you cover", ""), ("s12_prov_bio", "แนะนำตัว/ผลงาน", "About you / past work", ""), ("s12_prov_submit", "ส่งใบสมัคร", "Submit application", ""),
 ("s12_provst_pending", "รอทีมงานตรวจใบสมัคร", "Awaiting review", ""), ("s12_provst_approved", "อนุมัติแล้ว", "Approved", ""), ("s12_provst_rejected", "ไม่ผ่านการอนุมัติ", "Not approved", ""), ("s12_provst_suspended", "ถูกระงับ", "Suspended", ""),
 ("s12_prov_manage_creds", "จัดการเอกสาร", "Manage documents", ""),
 ("s12_cred_title", "เอกสารยืนยัน", "Verification documents", ""), ("s12_cred_desc", "เจ้าหน้าที่จะตรวจทีละรายการ — ต้องมีบัตร/ทะเบียนนิติบุคคลที่ตรวจแล้วอย่างน้อย 1 รายการจึงจะได้รับอนุมัติ และงานที่ต้องใช้ใบอนุญาตต้องมีใบอนุญาตที่ตรวจแล้ว", "Staff check each one — at least one verified ID or company document is needed for approval, and licensed work needs a verified licence", ""),
 ("s12_cred_none", "ยังไม่มีเอกสาร", "No documents yet", ""), ("s12_cred_kind", "ชนิดเอกสาร", "Document type", ""), ("s12_cred_label", "คำอธิบาย (เช่น เลขใบอนุญาต)", "Label (e.g. licence number)", ""), ("s12_cred_file", "ไฟล์เอกสาร", "Document file", ""), ("s12_cred_pick", "กรุณาเลือกไฟล์", "Please choose a file", ""), ("s12_cred_upload", "อัปโหลดเอกสาร", "Upload document", ""),
 ("s12_cred_id_card", "บัตรประชาชน/พาสปอร์ต", "ID card / passport", ""), ("s12_cred_company_reg", "ทะเบียนนิติบุคคล", "Company registration", ""), ("s12_cred_license", "ใบอนุญาตประกอบวิชาชีพ/กิจการ", "Professional / business licence", ""), ("s12_cred_insurance", "ประกันภัยความรับผิด", "Liability insurance", ""), ("s12_cred_other", "เอกสารอื่น", "Other", ""),
 ("s12_credst_pending", "รอตรวจ", "Pending", ""), ("s12_credst_verified", "ตรวจแล้ว", "Verified", ""), ("s12_credst_rejected", "ไม่ผ่าน", "Rejected", ""), ("s12_cred_view", "ดูไฟล์", "View file", ""), ("s12_cred_expires", "หมดอายุวันที่", "Expires on", ""), ("s12_cred_verify", "ตรวจแล้ว ผ่าน", "Verified", ""),
 ("s12_pkpi_todo", "ต้องทำ", "To do", ""), ("s12_pkpi_waiting", "รอลูกค้า", "Waiting", ""), ("s12_pj_todo", "งานที่ต้องทำ", "To do", ""), ("s12_pj_waiting", "รอลูกค้าดำเนินการ", "Waiting on the customer", ""), ("s12_pj_rest", "งานอื่น", "Other jobs", ""), ("s12_prov_no_jobs", "ยังไม่มีงาน — เมื่อทีมจับคู่งานให้ จะแสดงที่นี่", "No jobs yet — matched jobs will appear here", ""),
])

# ───────── รายงานรายวัน · งานเพิ่ม-ลด · ส่งงาน ─────────
S([
 ("s12_start_work", "เริ่มงาน", "Start work", ""),
 ("s12_log_today", "อัปเดตวันนี้ ({date})", "Today's update ({date})", ""), ("s12_log_tasks", "งานที่ทำวันนี้", "Tasks today", ""), ("s12_log_task_ph", "เช่น ปูกระเบื้องผนังห้องน้ำ", "e.g. tile the bathroom wall", ""),
 ("s12_log_phases", "ขั้นงานที่เสร็จแล้ว", "Phases finished", ""), ("s12_log_progress", "ความคืบหน้ารวม", "Overall progress", ""), ("s12_log_summary", "สรุปสิ่งที่ทำ", "Summary", ""),
 ("s12_log_photos", "รูปหน้างาน (อย่างน้อย {n} รูป)", "Site photos (at least {n})", ""), ("s12_log_photo_count", "อัปโหลดแล้ว {n} / ขั้นต่ำ {min}", "Uploaded {n} / minimum {min}", ""),
 ("s12_log_problem", "มีปัญหาหรือเหตุล่าช้า?", "Any problem or delay?", ""), ("s12_log_delay_reason", "สาเหตุ", "Reason", ""), ("s12_log_delay_days", "ล่าช้ากี่วัน", "Days of delay", ""), ("s12_log_issues", "รายละเอียดปัญหา/สิ่งที่ต้องขอจากลูกค้า", "Problem details / what you need from the customer", ""), ("s12_log_send", "ส่งรายงานให้ลูกค้า", "Send report to the customer", ""),
 ("s12_changes_title", "งานเพิ่ม-ลดและเลื่อนกำหนด", "Changes (extras, reductions, schedule)", ""), ("s12_chg_open", "เสนองานเพิ่ม-ลด/เลื่อนกำหนด", "Propose a change", ""), ("s12_chg_title", "หัวข้อ", "Title", ""), ("s12_chg_detail", "รายละเอียด", "Details", ""),
 ("s12_chg_amount", "ยอดเงิน (บาท)", "Amount (THB)", ""), ("s12_chg_amount_hint", "บวก = งานเพิ่ม · ลบ = งานลด · 0 = เลื่อนกำหนดอย่างเดียว", "Positive = extra work · negative = reduction · 0 = schedule only", ""), ("s12_chg_days", "ปรับจำนวนวัน", "Days to add/remove", ""), ("s12_chg_days_hint", "บวก = เลื่อนออกไป", "Positive = later finish", ""),
 ("s12_chg_send", "ส่งให้ลูกค้าอนุมัติ", "Send for approval", ""), ("s12_chg_cancel", "ยกเลิกข้อเสนอ", "Withdraw", ""),
 ("s12_ready_title", "ส่งงานตรวจรับ", "Hand over for inspection", ""), ("s12_mark_ready", "งานเสร็จ ขอตรวจรับ", "Work complete — request inspection", ""), ("s12_ready_hint", "ต้องความคืบหน้า 100% และติ๊กทุกขั้นงานว่าเสร็จก่อน", "Needs 100% progress and every phase marked done", ""),
 ("s12_waiting_customer", "รอลูกค้าตรวจรับตามเช็กลิสต์", "Waiting for the customer to inspect", ""),
])

# ───────── ตรวจรับ · งานแก้ · ประกัน · รีวิว · ข้อพิพาท ─────────
S([
 ("s12_inspect_title", "ตรวจรับงาน", "Acceptance inspection", ""), ("s12_round", "รอบที่ {n}", "round {n}", ""),
 ("s12_insp_summary", "ผ่าน {pass} · ไม่ผ่าน {fail} · ยังไม่ตรวจ {pending}", "Passed {pass} · failed {fail} · not yet checked {pending}", ""),
 ("s12_pass", "ผ่าน", "Pass", ""), ("s12_fail", "ไม่ผ่าน", "Fail", ""), ("s12_waived", "ยอมรับโดยมีหมายเหตุ", "Accepted with remarks", ""), ("s12_fail_note", "ไม่ผ่านเพราะอะไร / ต้องแก้อะไร", "What is wrong / what to fix", ""),
 ("s12_add_evidence", "แนบรูปหลักฐาน", "Attach evidence photo", ""), ("s12_accept_with_remark", "ยอมรับข้อนี้โดยมีหมายเหตุ", "Accept this item with remarks", ""), ("s12_add_item", "เพิ่มข้อที่อยากตรวจเอง", "Add an item you want to check", ""),
 ("s12_submit_inspection", "ส่งผลตรวจ", "Submit inspection", ""), ("s12_send_rework", "ส่งให้ทีมแก้ ({n} ข้อ)", "Send {n} items for fixing", ""),
 ("s12_signoff_title", "ผ่านครบแล้ว — ลงนามรับมอบงาน", "All passed — sign the handover", ""), ("s12_signoff_desc", "การรับมอบหมายถึงงานตรงตามที่ตกลงและเช็กลิสต์ผ่านแล้ว ระบบจะเปิดงวดเงินประกันผลงานและเริ่มช่วงรับประกัน", "Accepting confirms the work matches the agreement and the checklist passed. The retention instalment opens and the warranty starts", ""),
 ("s12_signoff_remarks", "หมายเหตุ (ไม่บังคับ)", "Remarks (optional)", ""), ("s12_signoff_btn", "ลงนามรับมอบงาน", "Sign the handover", ""),
 ("s12_defects_title", "งานแก้", "Fixes", ""), ("s12_fix_note", "แก้อะไรไปบ้าง", "What was fixed", ""), ("s12_add_fix_photo", "แนบรูปหลังแก้", "Attach after-fix photo", ""), ("s12_fix_send", "แจ้งว่าแก้แล้ว", "Mark as fixed", ""),
 ("s12_resubmit", "แก้ครบแล้ว ส่งให้ลูกค้าตรวจซ้ำ", "All fixed — send for re-inspection", ""),
 ("s12_warranty_title", "ช่วงรับประกัน", "Warranty", ""), ("s12_claim_new", "แจ้งปัญหาในช่วงรับประกัน", "Report a problem under warranty", ""), ("s12_claim_title", "ปัญหาที่พบ", "The problem", ""), ("s12_claim_detail", "รายละเอียด", "Details", ""), ("s12_claim_send", "ส่งเรื่องให้ผู้ให้บริการ", "Send to the provider", ""),
 ("s12_claim_resolution", "ผลการแก้ไข", "Resolution", ""), ("s12_claim_inprogress", "กำลังดำเนินการ", "Mark in progress", ""), ("s12_claim_resolve", "แก้ไขแล้ว", "Resolved", ""),
 ("s12_review_title", "รีวิวผู้ให้บริการ", "Review the provider", ""), ("s12_review_none", "ลูกค้ายังไม่ได้รีวิว", "No review yet", ""), ("s12_review_comment", "ความเห็นเพิ่มเติม", "Comments", ""), ("s12_review_send", "ส่งรีวิว", "Send review", ""),
 ("s12_rate_punctual", "ตรงเวลา", "Punctuality", ""), ("s12_rate_quality", "คุณภาพงาน", "Quality", ""), ("s12_rate_communication", "การสื่อสาร", "Communication", ""), ("s12_rate_clean", "ความสะอาด", "Tidiness", ""), ("s12_rate_price", "ราคาตามตกลง", "Price as agreed", ""),
 ("s12_disputes_title", "ข้อพิพาท", "Disputes", ""), ("s12_dispute_open", "มีปัญหา? ขอให้ NSpace ช่วยไกล่เกลี่ย", "Problem? Ask NSpace to mediate", ""), ("s12_dispute_desc", "ผู้ประสานงานจะดูหลักฐานในระบบ (รายงาน รูป ข้อความ) แล้วตัดสิน งานจะพักไว้ระหว่างนี้", "A coordinator reviews the evidence in the system (reports, photos, messages) and decides. The job is paused meanwhile", ""),
 ("s12_dispute_reason", "เหตุผล", "Reason", ""), ("s12_dispute_send", "ส่งเรื่องไกล่เกลี่ย", "Open the dispute", ""),
])

# ───────── แอดมิน ─────────
S([
 ("s12_adm_desc", "กระดานงานบริการ จับคู่ผู้ให้บริการ ตรวจเอกสาร และไกล่เกลี่ย", "Service board: match providers, verify documents and mediate", ""), ("s12_adm_tab_orders", "ใบงาน", "Jobs", ""), ("s12_adm_tab_providers", "ผู้ให้บริการ", "Providers", ""), ("s12_adm_tab_catalog", "แคตตาล็อก/แม่แบบ", "Catalogue / templates", ""),
 ("s12_adm_kpi_open", "ใบงานที่เปิดอยู่", "Open jobs", ""), ("s12_adm_kpi_attention", "ต้องดูแล", "Need attention", ""), ("s12_adm_kpi_apps", "ใบสมัครรอตรวจ", "Applications to review", ""), ("s12_adm_kpi_creds", "เอกสารรอตรวจ", "Documents to review", ""),
 ("s12_adm_board", "กระดานงานตามสถานะ", "Jobs by status", ""), ("s12_adm_filter", "กรองรายการ", "Filter jobs", ""), ("s12_adm_f_open", "ที่เปิดอยู่", "Open", ""), ("s12_adm_f_attention", "ต้องดูแล", "Needs attention", ""),
 ("s12_adm_actions", "การดำเนินการของผู้ประสานงาน", "Coordinator actions", ""), ("s12_adm_no_actions", "ไม่มีรายการที่ต้องดำเนินการ", "Nothing to do here", ""),
 ("s12_match_title", "จับคู่ผู้ให้บริการ", "Match a provider", ""), ("s12_match_pick", "เลือกผู้ให้บริการ", "Choose a provider", ""), ("s12_match_nofit", "ไม่ตรงบริการ/พื้นที่", "does not fit", ""), ("s12_match_send", "จับคู่และแจ้งผู้ให้บริการ", "Match and notify", ""),
 ("s12_coord_title", "ลูกค้าเงียบหลังงานเสร็จ", "Customer silent after completion", ""), ("s12_coord_desc", "ลูกค้าไม่ตรวจรับครบกำหนด (หรือแก้เกินรอบ) — ตัดสินใจรับมอบแทน หรือรออีกรอบ", "The customer did not inspect in time (or too many rework rounds) — accept on their behalf or wait another cycle", ""),
 ("s12_coord_note", "เหตุผล/หลักฐานที่ตรวจแล้ว", "Reason / evidence reviewed", ""), ("s12_coord_accept", "รับมอบงานแทนลูกค้า", "Accept on the customer's behalf", ""), ("s12_coord_wait", "รออีกรอบ", "Wait another cycle", ""),
 ("s12_dispute_admin", "ข้อพิพาทที่รอตัดสิน", "Dispute to decide", ""), ("s12_dispute_resolution", "ผลการไกล่เกลี่ย/เหตุผล", "Resolution / reasoning", ""), ("s12_dispute_back", "หลังตัดสินให้ใบงานไปที่", "After the decision move the job to", ""), ("s12_dispute_resolve", "ตัดสินข้อพิพาท", "Resolve the dispute", ""),
 ("s12_adm_providers_desc", "ตรวจใบสมัครและเอกสาร — เอกสารยังไม่ตรวจ = สถานะ \"รอตรวจ\" จริง", "Review applications and documents — unverified documents stay genuinely \"pending\"", ""), ("s12_review_note", "หมายเหตุผู้ตรวจ", "Reviewer note", ""),
 ("s12_adm_catalog_desc", "แม่แบบของทุกบริการ: เปิด/ปิด ชื่อ ค่าบริการแพลตฟอร์ม งวดเงิน ระยะประกัน รูปขั้นต่ำต่อวัน — ราคาและเงื่อนไขเป็นค่าตั้งต้น รอทนาย/วิศวกรตรวจ", "Templates for every service: on/off, names, platform fee, payment split, warranty, minimum daily photos — prices and terms are defaults awaiting lawyer/engineer review", ""),
 ("s12_type_active", "เปิดรับคำขอบริการนี้", "Open this service for requests", ""), ("s12_type_price_mode", "รูปแบบราคา", "Pricing mode", ""), ("s12_price_quote", "ขอใบเสนอราคา", "Quote on request", ""), ("s12_price_fixed", "ราคาคงที่", "Fixed price", ""), ("s12_price_sqm", "ต่อ ตร.ม.", "Per sqm", ""),
 ("s12_type_base_price", "ราคาอ้างอิง (บาท)", "Reference price (THB)", ""), ("s12_type_fee", "ค่าบริการแพลตฟอร์ม %", "Platform fee %", ""), ("s12_type_warranty", "ระยะประกัน (วัน)", "Warranty (days)", ""), ("s12_type_photos", "รูปขั้นต่ำต่อวัน", "Minimum photos per day", ""),
 ("s12_type_license", "ต้องใช้ใบอนุญาต (ผู้ให้บริการต้องมีใบอนุญาตที่ตรวจแล้ว)", "Needs a licence (provider must hold a verified licence)", ""), ("s12_type_deposit_pct", "มัดจำ %", "Deposit %", ""), ("s12_type_progress_pct", "งวดระหว่างทาง %", "Progress %", ""), ("s12_type_handover_pct", "งวดส่งมอบ %", "Handover %", ""), ("s12_type_retention_pct", "เงินประกันผลงาน %", "Retention %", ""),
 ("s12_type_sum", "รวมงวดเงิน", "Split total", ""), ("s12_type_desc", "คำอธิบาย", "Description", ""),
])

# ───────── ข้อความ "ตอนนี้ต้องทำอะไร" ตามบทบาท × สถานะ ─────────
NEXT = {
 "customer": {
  "requested": ("ทีม NSpace กำลังจับคู่ผู้ให้บริการที่เหมาะกับงานของคุณ — คุณจะได้แจ้งเตือนเมื่อจับคู่แล้ว", "NSpace is matching a suitable provider — you will be notified"),
  "matched": ("จับคู่ผู้ให้บริการแล้ว กำลังรอนัดวันสำรวจหน้างาน", "A provider is matched — waiting for a survey date"),
  "survey": ("ผู้ให้บริการกำลังสำรวจหน้างานและจัดทำใบเสนอราคา — คุยหรือส่งรูปเพิ่มได้ที่ช่องข้อความด้านล่าง", "The provider is surveying and preparing the quote — chat or add photos below"),
  "quoted": ("ตรวจใบเสนอราคาและสัญญา แล้วอนุมัติ/ลงนาม หรือขอให้แก้", "Review the quote and contract, then approve and sign — or ask for changes"),
  "awaiting_deposit": ("ชำระงวดมัดจำ แล้วทีมจะนัดวันเริ่มงานให้", "Pay the deposit and the team will confirm the start"),
  "scheduled": ("ชำระมัดจำแล้ว — รอวันเริ่มงานตามที่ตกลง", "Deposit paid — waiting for the agreed start date"),
  "in_progress": ("ผู้ให้บริการกำลังทำงานและรายงานทุกวัน — ตรวจดูรูปและถามได้ตลอด งวดระหว่างทางจะถึงกำหนดเมื่อคืบหน้า 50%", "Work is under way with daily reports — review photos and ask questions; the progress instalment falls due at 50%"),
  "paused": ("งานพักชั่วคราว", "Work is paused"),
  "ready_for_inspection": ("งานเสร็จแล้ว — ตรวจรับตามเช็กลิสต์ ผ่าน/ไม่ผ่านทีละข้อ แล้วส่งผลตรวจ", "Work is complete — go through the checklist item by item and submit"),
  "rework": ("ส่งงานกลับให้ทีมแก้แล้ว — ทีมจะแจ้งเมื่อแก้ครบเพื่อให้คุณตรวจซ้ำเฉพาะข้อที่แก้", "Items were sent back — the team will tell you when they are fixed so you can re-inspect just those"),
  "accepted": ("รับมอบงานแล้ว", "Work accepted"),
  "awaiting_retention": ("ชำระเงินประกันผลงาน แล้วช่วงรับประกันจะเริ่ม", "Pay the retention and the warranty period will start"),
  "warranty": ("อยู่ในช่วงรับประกัน — พบปัญหาแจ้งได้ในใบงานนี้ และอย่าลืมรีวิวผู้ให้บริการ", "Under warranty — report problems here, and please review the provider"),
  "closed": ("ปิดงานเรียบร้อย ขอบคุณที่ใช้บริการ", "Closed — thank you"), "cancelled": ("ใบงานนี้ถูกยกเลิก", "This job was cancelled"),
  "disputed": ("ผู้ประสานงานกำลังไกล่เกลี่ย — เพิ่มข้อมูลที่ช่องข้อความได้", "A coordinator is mediating — add information in the messages"),
 },
 "provider": {
  "requested": ("รอทีมงานจับคู่", "Waiting to be matched"),
  "matched": ("มีงานใหม่ — นัดวันสำรวจหน้างาน หรือปฏิเสธงาน", "New job — set a survey time or decline"),
  "survey": ("ไปสำรวจหน้างาน แล้วทำใบเสนอราคาแยกรายการ แผนงาน และงวดเงิน", "Survey the site, then prepare the itemised quote, phases and payment split"),
  "quoted": ("รอลูกค้าตรวจและอนุมัติใบเสนอราคา", "Waiting for the customer to review and approve"),
  "awaiting_deposit": ("ลูกค้าเซ็นสัญญาแล้ว รอชำระมัดจำ", "Contract signed — waiting for the deposit"),
  "scheduled": ("มัดจำผ่านแล้ว — กด \"เริ่มงาน\" ในวันเริ่มงานที่ตกลง", "Deposit cleared — press Start work on the agreed day"),
  "in_progress": ("ส่งรายงานทุกวันทำงานพร้อมรูปตามขั้นต่ำ (เตือน 17:00) เมื่อครบ 100% กดส่งตรวจรับ", "Send a report with the minimum photos every working day (reminder at 17:00); at 100% hand over for inspection"),
  "paused": ("งานพักชั่วคราว", "Work is paused"),
  "ready_for_inspection": ("รอลูกค้าตรวจรับตามเช็กลิสต์", "Waiting for the customer's inspection"),
  "rework": ("แก้ข้อที่ไม่ผ่าน แนบรูปหลังแก้ แล้วส่งให้ลูกค้าตรวจซ้ำ", "Fix the failed items, attach after photos and send for re-inspection"),
  "accepted": ("ลูกค้ารับมอบแล้ว", "The customer accepted the work"), "awaiting_retention": ("รอลูกค้าชำระเงินประกันผลงาน", "Waiting for the retention payment"),
  "warranty": ("อยู่ในช่วงรับประกัน — ตอบการแจ้งปัญหาของลูกค้า", "Under warranty — respond to the customer's claims"), "closed": ("ปิดงานเรียบร้อย", "Closed"), "cancelled": ("ใบงานนี้ถูกยกเลิก", "This job was cancelled"),
  "disputed": ("ผู้ประสานงานกำลังไกล่เกลี่ย — เพิ่มข้อมูลที่ช่องข้อความได้", "A coordinator is mediating — add information in the messages"),
 },
 "staff": {
  "requested": ("จับคู่ผู้ให้บริการที่ตรงบริการ/พื้นที่/ใบอนุญาต", "Match a provider that fits the service, area and licence"), "matched": ("รอผู้ให้บริการนัดสำรวจ", "Waiting for the provider to book a survey"),
  "survey": ("รอใบเสนอราคา", "Waiting for the quote"), "quoted": ("รอลูกค้าอนุมัติ", "Waiting for the customer to approve"), "awaiting_deposit": ("ตรวจสลิปมัดจำที่ /admin/payments", "Verify the deposit slip in /admin/payments"),
  "scheduled": ("รอวันเริ่มงาน", "Waiting for the start day"), "in_progress": ("ติดตามรายงานรายวัน — งานที่ขาดรายงานจะแจ้งเตือน", "Watch the daily reports — missing ones raise alerts"), "paused": ("งานพักชั่วคราว", "Paused"),
  "ready_for_inspection": ("รอลูกค้าตรวจรับ (เงียบเกิน 7 วันระบบจะส่งมาให้ตัดสิน)", "Waiting for the customer (after 7 days of silence it comes to you)"), "rework": ("รอผู้ให้บริการแก้ — แก้เกิน 2 รอบควรไกล่เกลี่ย", "Waiting for fixes — mediate after 2 rounds"),
  "accepted": ("รับมอบแล้ว", "Accepted"), "awaiting_retention": ("ตรวจสลิปเงินประกันผลงานที่ /admin/payments", "Verify the retention slip in /admin/payments"), "warranty": ("ช่วงรับประกัน", "Under warranty"), "closed": ("ปิดงาน", "Closed"), "cancelled": ("ยกเลิก", "Cancelled"), "disputed": ("ตัดสินข้อพิพาทด้านบน", "Decide the dispute above"),
 },
}
S([(f"s12_next_{v}_{st}", th, en) for v, d in NEXT.items() for st, (th, en) in d.items()])
