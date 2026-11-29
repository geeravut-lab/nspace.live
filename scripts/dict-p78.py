#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-p78.ts (เฟส 7–8) จากตารางสามช่อง (key, ไทย, English)
# ใช้: python3 scripts/dict-p78.py   (แก้ข้อความที่ไฟล์นี้ แล้วรันใหม่)
import json, pathlib, re

T = []
def add(key, th, en): T.append((key, th, en))
def many(rows):
    for r in rows: add(*r)

# ───────────── เฟส 7: Admin Suite ─────────────
many([
 ("navAdminAudit","บันทึกการใช้งาน (Audit)","Audit trail"),
 ("navAdminAnalytics","สถิติการใช้งาน","Usage analytics"),
 ("navAdminUsers","จัดการผู้ใช้","Users"),
 ("aud_title","บันทึกการใช้งาน (Audit trail)","Audit trail"),
 ("aud_desc","ใครทำอะไร เมื่อไร กับข้อมูลไหน — แก้/ลบไม่ได้ และไม่เก็บข้อมูลส่วนบุคคลในรายละเอียด","Who did what, when, to which record — immutable, and no personal data in the details."),
 ("aud_master","เปิดการเก็บบันทึก","Record audit events"),
 ("aud_master_desc","ปิด = หยุดเก็บทุกกลุ่ม ยกเว้นกลุ่ม audit (การเปลี่ยนสวิตช์ ส่งออก ลบ) ซึ่งเก็บเสมอ","Off = stop recording every group except 'audit' (switch changes, exports, purges), which is always kept."),
 ("aud_groups","ชนิด event ที่จะเก็บ","Event types to record"),
 ("aud_groups_desc","ติ๊กเฉพาะกลุ่มที่ต้องการเก็บ (กลุ่มใหม่จะโผล่ในรายการเองเมื่อมี event เกิดขึ้น)","Tick the groups you want recorded (new groups appear here once an event of that kind happens)."),
 ("aud_always","เก็บเสมอ","always on"),
 ("aud_from","ตั้งแต่วันที่","From"),("aud_to","ถึงวันที่","To"),("aud_group","กลุ่ม","Group"),("aud_role","บทบาท","Role"),
 ("aud_apply","กรอง","Filter"),("aud_csv","ส่งออก CSV","Export CSV"),
 ("aud_at","เวลา","Time"),("aud_actor","ผู้กระทำ","Actor"),("aud_action","การกระทำ","Action"),("aud_entity","ข้อมูล","Record"),
 ("aud_empty","ไม่มีรายการ","Nothing here"),("aud_older","รายการก่อนหน้า","Older"),
 ("aud_purge_title","ลบบันทึกเก่า","Purge old records"),
 ("aud_purge_desc","ลบได้เฉพาะบันทึกที่เก่ากว่า 4 ปี และการลบจะถูกบันทึกไว้ตลอดไป","Only records older than 4 years can be deleted, and the purge itself is kept forever."),
 ("aud_purge_type","พิมพ์ PURGE เพื่อยืนยัน","Type PURGE to confirm"),("aud_purge_btn","ลบบันทึกเก่า","Purge"),("aud_purged","ลบแล้ว (แถว)","Purged (rows)"),
 ("err_confirm_text","คำยืนยันไม่ถูกต้อง","Confirmation text is wrong"),
 ("usr_title","จัดการผู้ใช้","Users"),("usr_desc","ค้นหา ระงับ/คืนสิทธิ์ และให้บทบาทเจ้าหน้าที่ — แอดมินถูกระงับไม่ได้","Search, suspend/restore and grant staff — admins cannot be suspended."),
 ("usr_search","ค้นหาชื่อ","Search name"),("usr_status","สถานะ","Status"),("usr_suspended","ถูกระงับ","Suspended"),("usr_reason","เหตุผล","Reason"),
 ("usr_suspend","ระงับ","Suspend"),("usr_restore","คืนสิทธิ์","Restore"),("usr_staff_on","ให้เป็นเจ้าหน้าที่","Make staff"),("usr_staff_off","ถอนเจ้าหน้าที่","Remove staff"),("usr_total","ผู้ใช้ทั้งหมด","Users"),
 ("err_user_protected","ระงับแอดมินหรือตัวเองไม่ได้","You cannot suspend an admin or yourself"),
 ("an_title","สถิติการใช้งาน","Usage analytics"),("an_desc","นับจากตารางของเราเอง ไม่ส่งข้อมูลให้บริการภายนอก และไม่เก็บเนื้อหาที่ผู้ใช้กรอก","Counted from our own table — nothing is sent to third parties and no user content is stored."),
 ("an_range","ช่วงเวลา","Range"),("an_days","วัน","days"),("an_daily","ผู้ใช้ active ต่อวัน","Active users per day"),
 ("an_f_supply","ฝั่งผู้ลงประกาศ","Supply funnel"),("an_f_demand","ฝั่งผู้ซื้อ/เช่า","Demand funnel"),("an_f_revenue","รายได้","Revenue funnel"),
 ("an_funnel_note","funnel นับ 'จำนวนคนต่อขั้นในช่วงเวลา' ไม่ใช่ cohort — ขั้นหลังอาจมากกว่าขั้นก่อนได้","Funnels count people per step within the range, not a cohort — a later step can exceed an earlier one."),
 ("an_retention","การกลับมาใช้ (retention)","Retention"),("an_cohort","ผู้สมัครในช่วง","Signups in range"),
 ("an_event","เหตุการณ์","Event"),("an_times","ครั้ง","Times"),("an_users","คน","People"),
 ("ev_signup","สมัคร/เข้าใช้ครั้งแรก","Signed up"),("ev_listing_created","เริ่มสร้างประกาศ","Started a listing"),("ev_listing_submitted","ส่งประกาศตรวจ","Submitted for review"),("ev_listing_published","ประกาศเผยแพร่","Published"),
 ("ev_favorite_added","บันทึกรายการโปรด","Saved a favourite"),("ev_chat_started","เริ่มแชต","Started a chat"),("ev_viewing_requested","ขอนัดชม","Requested a viewing"),("ev_offer_made","เสนอราคา","Made an offer"),("ev_review_posted","รีวิว","Posted a review"),
 ("ev_ai_used","ใช้ AI","Used AI"),("ev_report_viewed","เปิดรายงานฮวงจุ้ย","Opened a feng shui report"),
 ("ev_payment_created","สร้างรายการชำระ","Payment created"),("ev_payment_submitted","ส่งสลิป","Slip submitted"),("ev_payment_approved","อนุมัติการชำระ","Payment approved"),
 ("ev_boost_started","เริ่ม Boost","Boost started"),("ev_plan_started","เริ่มแพ็กเกจ","Plan started"),("ev_contract_signed","เซ็นสัญญา","Contract signed"),("ev_invoice_paid","ชำระใบแจ้งหนี้","Invoice paid"),("ev_repair_requested","แจ้งซ่อม","Repair requested"),("ev_expert_booked","จองซินแส","Expert booked"),
])

# ───────────── เฟส 8: รายได้ · ชำระเงิน · สัญญา · ซินแส ─────────────
many([
 ("navPayments","การชำระเงินของฉัน","My payments"),("navContracts","สัญญาเช่า","Lease contracts"),("navOwnerIncome","รายได้เจ้าของ","Owner income"),
 ("navPlans","แพ็กเกจ & ราคา","Plans & pricing"),("navExperts","ปรึกษาซินแส","Feng shui experts"),("navExpertMe","งานซินแสของฉัน","My expert desk"),
 ("navAdminPayments","ตรวจสลิปชำระเงิน","Payment review"),("navAdminPricing","ราคา & บัญชีรับเงิน","Pricing & payee"),("navAdminExperts","อนุมัติซินแส","Expert approvals"),
 ("pay_title","ชำระเงิน","Pay"),("pay_desc","สแกน QR PromptPay แล้วอัปโหลดสลิป — ทีมงานตรวจก่อนจึงมีผล (ระบบไม่ถือเงินแทนใคร)","Scan the PromptPay QR and upload the slip — our team reviews it before it takes effect (we never hold money on anyone's behalf)."),
 ("pay_ref","รหัสอ้างอิง (ใส่ในบันทึกช่วยจำตอนโอน)","Reference (put it in the transfer memo)"),("pay_account","ชื่อบัญชีผู้รับ","Payee name"),
 ("pay_qr_alt","QR PromptPay สำหรับชำระเงิน","PromptPay QR for this payment"),("pay_no_target","ผู้ดูแลยังไม่ได้ตั้งบัญชีรับเงิน — กรุณารอ","The payee account has not been set up yet — please wait."),
 ("pay_note_ref","ยอดและรหัสอ้างอิงต้องตรงกับที่แสดง","Amount and reference must match what is shown."),
 ("pay_upload","อัปโหลดสลิป (JPG/PNG/WebP ≤ 4 MB)","Upload the slip (JPG/PNG/WebP, ≤ 4 MB)"),("pay_upload_hint","ใช้เฉพาะตรวจการชำระ เก็บแบบส่วนตัว เจ้าหน้าที่เท่านั้นที่เปิดดูได้","Used only to verify the payment, stored privately and visible to staff only."),
 ("pay_pick_slip","เลือกไฟล์สลิปก่อน","Choose a slip file first"),("pay_submit","ส่งสลิปให้ตรวจ","Send slip for review"),("pay_cancel","ยกเลิกรายการ","Cancel this payment"),
 ("pay_wait","ส่งสลิปแล้ว — รอทีมงานตรวจ (ยังไม่มีผลจนกว่าจะอนุมัติ)","Slip received — waiting for review (nothing takes effect until approved)."),
 ("pay_done","อนุมัติแล้ว — ขอบคุณ","Approved — thank you."),("pay_rejected_note","เหตุผลที่ไม่ผ่าน","Reason it was rejected"),
 ("pay_disclaimer","ราคาเป็นค่าบริการของ NSpace เท่านั้น ไม่ใช่เงินมัดจำ/ค่าเช่า/ค่าทรัพย์ที่ตกลงกับเจ้าของนอกระบบ","Prices are NSpace service fees only — not deposits, rent or property payments agreed with owners off-platform."),
 ("pay_list_desc","รายการชำระทั้งหมดและสถานะ","All your payments and their status"),("pay_empty","ยังไม่มีรายการชำระ","No payments yet"),("pay_open","เปิด","Open"),
 ("pay_kind_boost","โปรโมตประกาศ","Listing boost"),("pay_kind_plan","แพ็กเกจนายหน้า","Agent plan"),("pay_kind_fs_report","รายงานฮวงจุ้ยฉบับเต็ม","Full feng shui report"),("pay_kind_fs_pack","แพ็กรายงานฮวงจุ้ย 5 หลัง","Feng shui report pack (5)"),("pay_kind_expert","ค่าปรึกษาซินแส","Expert consultation"),("pay_kind_rent","ค่าเช่า","Rent"),
 ("pay_st_awaiting_payment","รอชำระ","Awaiting payment"),("pay_st_awaiting_review","รอตรวจสลิป","Slip under review"),("pay_st_approved","อนุมัติแล้ว","Approved"),("pay_st_rejected","ไม่ผ่าน","Rejected"),("pay_st_cancelled","ยกเลิก","Cancelled"),("pay_st_refunded","คืนเงินแล้ว","Refunded"),
 ("pay_adm_desc","ตรวจสลิปที่ผู้ใช้ส่งมา อนุมัติแล้วจึงเริ่ม Boost/แพ็กเกจ/ปลดล็อก — ตรวจรายการของตัวเองไม่ได้","Review slips users sent; boosts, plans and unlocks start only once approved — you cannot review your own."),
 ("pay_view_slip","เปิดดูสลิป","View slip"),("pay_review_note","หมายเหตุ (จำเป็นเมื่อปฏิเสธ)","Note (required to reject)"),("pay_approve","อนุมัติ","Approve"),("pay_reject","ปฏิเสธ","Reject"),
 ("err_pay_state","สถานะรายการนี้เปลี่ยนไปแล้ว","This payment's status has changed"),("err_pay_fulfil","อนุมัติแล้วแต่ทำผลไม่สำเร็จ — คืนเป็นรอตรวจ ลองใหม่อีกครั้ง","Approved but could not be applied — returned to review; try again"),
 ("err_self_review","ตรวจรายการของตัวเองไม่ได้","You cannot review your own item"),("err_price_off","รายการนี้ยังไม่เปิดขาย","This item is not on sale"),("err_price_invalid","ราคาไม่ถูกต้อง","Invalid price"),("err_promptpay_invalid","เบอร์ PromptPay/เลขประจำตัว 13 หลักไม่ถูกต้อง","Invalid PromptPay phone / 13-digit ID"),
 ("err_boost_not_published","โปรโมตได้เฉพาะประกาศที่เผยแพร่แล้ว","Only published listings can be boosted"),("err_offmarket_plan","Off-market ใช้ได้กับแพ็กเกจ Pro เท่านั้น","Off-market needs the Pro plan"),
 ("pr_desc","ตั้งราคาค่าบริการ เปิด/ปิดแต่ละรายการ และบัญชี PromptPay ที่รับเงิน","Set service prices, switch each on/off, and the PromptPay payee"),
 ("pr_target","บัญชีรับเงิน (PromptPay)","Payee (PromptPay)"),("pr_target_desc","เบอร์มือถือ 10 หลัก หรือเลขประจำตัว/นิติบุคคล 13 หลัก — ใช้สร้าง QR ให้ผู้จ่าย","10-digit mobile or 13-digit ID — used to build the payer's QR"),("pr_promptpay","เบอร์/เลข PromptPay","PromptPay number"),("pr_prices","ราคา","Prices"),("pr_active","เปิดขาย","On sale"),
 ("plan_title","แพ็กเกจ & ราคา","Plans & pricing"),("plan_desc","แพ็กเกจนายหน้าและบริการเสริม — ชำระด้วย PromptPay ตรวจสลิปโดยทีมงาน","Agent plans and add-ons — pay by PromptPay, slips reviewed by our team."),
 ("plan_current","แพ็กเกจปัจจุบัน","Current plan"),("plan_until","ถึง","until"),("plan_credits","เครดิต Boost เหลือ","Boost credits left"),("plan_buy","สมัครแพ็กเกจนี้","Choose this plan"),
 ("plan_feat_credits","เครดิต Boost 7 วัน {n} ครั้ง/เดือน","{n} 7-day boosts per month"),("plan_feat_offmarket","ลงประกาศแบบ Off-market ได้","Off-market listings"),("plan_feat_no_offmarket","ไม่รวม Off-market","Off-market not included"),("plan_feat_badge","ป้ายนายหน้าบนประกาศ","Agent badge on listings"),
 ("plan_other","บริการเสริมอื่น ๆ","Other services"),("plan_note","ราคาเป็นค่าตั้งต้นที่แอดมินปรับได้ ยังไม่ผ่านการสำรวจตลาด","Starting prices set by the admin — not yet validated with market research."),("price_off","ยังไม่เปิดขาย","Not on sale yet"),
 ("boost_badge","แนะนำ","Featured"),("boost_go","โปรโมต","Boost"),("boost_extend","ต่อ Boost","Extend boost"),("boost_pick","เลือกระยะเวลาโปรโมต","Choose boost length"),("boost_7d","7 วัน","7 days"),("boost_30d","30 วัน","30 days"),
 ("offm_on","ตั้งเป็น Off-market","Make off-market"),("offm_off","เลิก Off-market","End off-market"),
 ("rl_title","รายงานฮวงจุ้ยฉบับเต็ม","Full feng shui report"),("rl_desc","ดูคะแนนรวมได้ฟรี — รายละเอียดทุกด้าน จุดเด่น/ข้อควรระวัง และวิธีปรับปรุง ปลดล็อกได้ต่อหลัง","The overall score is free — the full breakdown, flags and remedies unlock per property."),
 ("rl_buy","ปลดล็อกรายงาน {price}","Unlock report {price}"),("rl_use_credit","ใช้เครดิตปลดล็อก (เหลือ {n})","Unlock with a credit ({n} left)"),("rl_pack","ซื้อแพ็ก 5 หลัง","Buy a pack of 5"),
 ("ctr_title","สัญญาเช่า","Lease"),("ct_desc","แม่แบบสัญญาเช่าพร้อมลงนามอิเล็กทรอนิกส์แบบพิมพ์ชื่อ — เนื้อหาถูกล็อกด้วยแฮชหลังเจ้าของส่ง","Lease template with typed-name e-signature — terms are locked by a hash once the owner sends them."),
 ("ct_empty","ยังไม่มีสัญญา","No contracts yet"),("ct_as_owner","คุณเป็นผู้ให้เช่า","You are the lessor"),("ct_as_tenant","คุณเป็นผู้เช่า","You are the tenant"),
 ("ct_new","ร่างสัญญาเช่า","Draft a lease"),("ct_tenant","ผู้เช่า (ต้องเคยคุยเรื่องทรัพย์นี้)","Tenant (must have contacted you about this property)"),("ct_no_tenant","ยังไม่มีผู้ติดต่อเรื่องทรัพย์นี้ — ให้ผู้เช่าเริ่มแชตก่อน","No one has contacted you about this property yet — ask the tenant to start a chat first."),
 ("ct_rent","ค่าเช่า/เดือน (บาท)","Rent / month (THB)"),("ct_deposit","เงินประกัน (บาท)","Deposit (THB)"),("ct_start","วันเริ่มสัญญา","Start date"),("ct_end","วันสิ้นสุดสัญญา","End date"),("ct_dueday","ครบกำหนดชำระวันที่","Due day of month"),("ct_template","แม่แบบ","Template"),
 ("ct_legal_note","แม่แบบนี้ยังรอทนายตรวจ — ตัวเลขเงินประกัน/ค่าเช่าล่วงหน้าต้องไม่เกินเพดานตามประกาศ สคบ.","This template is pending legal review — deposit/advance caps follow the consumer-protection notice."),
 ("ct_create","สร้างร่างสัญญา","Create draft"),("ct_owner_sig","ผู้ให้เช่าลงนาม","Lessor signed"),("ct_tenant_sig","ผู้เช่าลงนาม","Tenant signed"),
 ("ct_legal_pending","แม่แบบสัญญา 'รอทนายตรวจ' — ใช้เพื่อสาธิตระบบ ห้ามใช้เป็นสัญญาจริงจนกว่าจะผ่านการตรวจ","The template is 'pending legal review' — for demonstration; do not use as a real contract until reviewed."),
 ("ct_sign_name","พิมพ์ชื่อ-นามสกุลเพื่อลงนาม","Type your full name to sign"),("ctr_send","ลงนามและส่งให้ผู้เช่า","Sign and send to tenant"),("ct_sign","ลงนามสัญญา","Sign the lease"),
 ("ct_sign_note","การพิมพ์ชื่อ = ลงนามอิเล็กทรอนิกส์; ระบบบันทึกเวลาและแฮชของเนื้อหา — เนื้อหาแก้ไม่ได้หลังส่ง","Typing your name is an e-signature; we record the time and a content hash — terms cannot change after sending."),
 ("ct_review_then_sign","โปรดตรวจเงื่อนไขด้านบนก่อนลงนาม","Please review the terms above before signing."),("ct_cancel","ยกเลิก","Cancel"),("ct_end_contract","สิ้นสุดสัญญา","End contract"),
 ("ct_invoices","ใบแจ้งหนี้ค่าเช่า","Rent invoices"),("ct_issue","ออกใบแจ้งหนี้","Issue invoices"),("ct_no_invoices","ยังไม่มีใบแจ้งหนี้","No invoices yet"),("ct_due","ครบกำหนด","due"),("ct_pay","ชำระ","Pay"),
 ("ct_repairs","แจ้งซ่อม","Repair requests"),("ct_repair_title","เรื่องที่ต้องซ่อม","What needs repair"),("ct_repair_detail","รายละเอียด (ไม่บังคับ)","Details (optional)"),("ct_repair_send","ส่งเรื่องแจ้งซ่อม","Send request"),("ct_no_repairs","ไม่มีเรื่องแจ้งซ่อม","No repair requests"),
 ("ct_cost","ค่าใช้จ่าย","Cost"),("ct_repair_progress","กำลังดำเนินการ","In progress"),("ct_repair_resolve","ซ่อมเสร็จ","Resolved"),
 ("ct_st_draft","ร่าง","Draft"),("ct_st_sent","รอผู้เช่าลงนาม","Awaiting tenant"),("ct_st_signed","ลงนามแล้ว","Signed"),("ct_st_cancelled","ยกเลิก","Cancelled"),("ct_st_ended","สิ้นสุด","Ended"),
 ("inv_st_issued","รอชำระ","Issued"),("inv_st_awaiting_review","รอตรวจสลิป","Slip under review"),("inv_st_paid","ชำระแล้ว","Paid"),("inv_st_void","ยกเลิก","Void"),
 ("rep_st_open","รอดำเนินการ","Open"),("rep_st_in_progress","กำลังดำเนินการ","In progress"),("rep_st_resolved","เสร็จแล้ว","Resolved"),("rep_st_cancelled","ยกเลิก","Cancelled"),
 ("err_contract_rent","ค่าเช่าไม่ถูกต้อง","Invalid rent"),("err_contract_deposit","เงินประกันต้องไม่เกิน 6 เท่าของค่าเช่า","Deposit must not exceed 6× rent"),("err_contract_dates","วันที่ไม่ถูกต้อง (ต้องเริ่มวันนี้เป็นต้นไป และสิ้นสุดหลังวันเริ่ม)","Invalid dates (start today or later, end after start)"),
 ("err_contract_long","สัญญาเกิน 3 ปีต้องจดทะเบียนที่สำนักงานที่ดิน — ทำนอกระบบ","Leases over 3 years must be registered at the land office — do it off-platform"),("err_contract_dueday","วันครบกำหนดต้องอยู่ระหว่าง 1–28","Due day must be 1–28"),
 ("err_contract_tenant","ผู้เช่าต้องเคยติดต่อเรื่องทรัพย์นี้ก่อน","The tenant must have contacted you about this property first"),("err_contract_state","สถานะสัญญาไม่รองรับการทำรายการนี้","The contract's status does not allow this"),("err_contract_tampered","เนื้อหาสัญญาไม่ตรงกับที่ลงนาม — ปฏิเสธ","Contract content no longer matches what was sent — refused"),
 ("err_signer_name","พิมพ์ชื่อ-นามสกุลให้ครบ","Type your full name"),("err_invoice_state","ใบแจ้งหนี้นี้ชำระ/ยกเลิกไปแล้ว","This invoice is already settled or void"),("err_repair_state","เรื่องนี้ปิดไปแล้ว","This request is closed"),
 ("inc_desc","สรุปรายได้ค่าเช่า ค่าซ่อม และค่าใช้จ่ายโปรโมต","Rent income, repair costs and promotion spend"),("inc_received","ค่าเช่าที่รับแล้ว","Rent received"),("inc_outstanding","ค่าเช่าค้างรับ","Outstanding"),("inc_overdue","เกินกำหนด","Overdue"),("inc_repairs","ค่าซ่อม","Repairs"),("inc_spend","ค่าโปรโมต/บริการ","Promotion & services"),("inc_net","สุทธิโดยประมาณ","Estimated net"),
 ("inc_by_month","รับค่าเช่ารายเดือน","Rent received by month"),("inc_none","ยังไม่มีรายการ","Nothing yet"),("inc_note","ตัวเลขนับจากรายการที่ตรวจสลิปแล้วเท่านั้น —","Only counts payments whose slips were reviewed —"),
 ("ex_desc","ผู้เชี่ยวชาญที่ผ่านการตรวจโดยทีมงาน — จองนัดออนไลน์หรือลงพื้นที่ แนบรายงานของระบบให้ดูก่อนได้","Experts approved by our team — book online or on-site; share the system's report beforehand."),
 ("ex_empty","ยังไม่มีซินแสที่เปิดรับจอง","No experts are open for booking yet"),("ex_book","ดูโปรไฟล์ / จอง","View / book"),("ex_fee","ค่าปรึกษา/ครั้ง","Fee per session"),
 ("ex_belief","ฮวงจุ้ยเป็นความเชื่อ ไม่ใช่ข้อเท็จจริงทางกฎหมาย/โครงสร้าง — ซินแสให้ความเห็นทางความเชื่อเท่านั้น","Feng shui is a belief system, not legal or structural fact — experts give beliefs-based opinions only."),
 ("ex_login","เข้าสู่ระบบเพื่อจอง","Sign in to book"),("ex_when","วัน-เวลาที่ต้องการ","Preferred date & time"),("ex_mode","รูปแบบ","Format"),("ex_mode_online","ออนไลน์","Online"),("ex_mode_onsite","ลงพื้นที่","On-site"),("ex_mode_both","ออนไลน์/ลงพื้นที่","Online / on-site"),
 ("ex_book_go","จองและชำระ","Book & pay"),("ex_review","รีวิวการปรึกษา","Review the session"),("rv_rating","คะแนน","Rating"),("ex_review_send","ส่งรีวิว","Send review"),
 ("ex_me_desc","สมัครเป็นซินแส/ผู้เชี่ยวชาญ และดูคำขอจองของคุณ","Apply as an expert and see your bookings"),("ex_headline","ตำแหน่ง/จุดเด่นสั้น ๆ","Headline"),("ex_bio","ประวัติ/ประสบการณ์","Background"),("ex_specialties","ความถนัด","Specialties"),
 ("ex_review_note","โปรไฟล์ต้องผ่านการอนุมัติจากทีมงานก่อนแสดงสาธารณะ (แก้ไขภายหลัง = ตรวจใหม่)","Profiles are public only after staff approval (edits go back to review)."),("ex_apply","สมัคร","Apply"),("ex_applied","ส่งโปรไฟล์ให้ตรวจแล้ว","Profile sent for review"),
 ("ex_requests","คำขอจอง","Booking requests"),("ex_no_requests","ยังไม่มีคำขอ","No requests yet"),("ex_net_note","แสดงยอดหลังหักส่วนแบ่งแพลตฟอร์ม","Shown after the platform's share"),("ex_complete","จบนัด","Mark done"),
 ("ex_st_pending","รอตรวจ","Pending review"),("ex_st_approved","อนุมัติแล้ว","Approved"),("ex_st_rejected","ไม่ผ่าน","Rejected"),
 ("cs_st_requested","รอชำระ/ยืนยัน","Requested"),("cs_st_confirmed","ยืนยันแล้ว","Confirmed"),("cs_st_completed","เสร็จสิ้น","Completed"),("cs_st_cancelled","ยกเลิก","Cancelled"),
 ("ex_adm_desc","อนุมัติ/ปฏิเสธโปรไฟล์ซินแส (ตรวจตัวเองไม่ได้)","Approve or reject expert profiles (not your own)"),
 ("ex_sp_residential","บ้านพักอาศัย","Residential"),("ex_sp_condo","คอนโด","Condo"),("ex_sp_land","ที่ดิน","Land"),("ex_sp_commercial","พาณิชย์","Commercial"),("ex_sp_renovation","ปรับปรุงบ้าน","Renovation"),("ex_sp_date_selection","เลือกฤกษ์","Date selection"),("ex_sp_family_analysis","วิเคราะห์ครอบครัว","Family analysis"),
 ("err_expert_fee","ค่าปรึกษาไม่ถูกต้อง","Invalid fee"),("err_expert_state","โปรไฟล์นี้ไม่ได้อยู่ในสถานะรอตรวจ","This profile is not pending"),("err_expert_notfound","ไม่พบซินแสที่เปิดรับจอง","Expert not available"),("err_expert_mode","ซินแสท่านนี้ไม่รับรูปแบบนี้","This expert does not offer that format"),("err_consult_state","สถานะนัดไม่รองรับรายการนี้","The booking's status does not allow this"),
 ("nt_payment_approved","การชำระเงินของคุณได้รับการอนุมัติ","Your payment was approved"),("nt_payment_rejected","สลิปของคุณไม่ผ่านการตรวจ — ดูเหตุผลแล้วส่งใหม่","Your slip was rejected — see the reason and resend"),
 ("nt_contract_sent","เจ้าของส่งสัญญาเช่าให้คุณลงนาม","The owner sent you a lease to sign"),("nt_contract_signed","ผู้เช่าลงนามสัญญาแล้ว","The tenant signed the lease"),
 ("nt_invoice_issued","มีใบแจ้งหนี้ค่าเช่าใหม่","New rent invoice"),("nt_invoice_due","ค่าเช่าใกล้ครบกำหนด","Rent is due soon"),("nt_invoice_overdue","ค่าเช่าเกินกำหนดชำระ","Rent is overdue"),("nt_invoice_overdue_owner","ผู้เช่ายังไม่ชำระค่าเช่าเกินกำหนด","A tenant's rent is overdue"),("nt_rent_paid","ได้รับค่าเช่าแล้ว (ตรวจสลิปผ่าน)","Rent received (slip verified)"),
 ("nt_repair_new","ผู้เช่าแจ้งซ่อมใหม่","New repair request"),("nt_repair_update","สถานะแจ้งซ่อมเปลี่ยนแล้ว","Repair request updated"),
 ("nt_expert_approved","โปรไฟล์ซินแสของคุณได้รับอนุมัติ","Your expert profile was approved"),("nt_expert_rejected","โปรไฟล์ซินแสของคุณไม่ผ่านการตรวจ","Your expert profile was not approved"),("nt_consult_confirmed","มีนัดปรึกษาที่ยืนยันแล้ว","A consultation is confirmed"),("nt_consult_done","การปรึกษาเสร็จสิ้น — ให้คะแนนได้","Consultation finished — you can rate it"),
 ("nt_boost_ended","Boost ของประกาศคุณสิ้นสุดแล้ว","Your listing's boost has ended"),
 ("rule_boost_expire","Boost หมดอายุ","Boost expiry"),("rule_rent_reminder","เตือนค่าเช่า","Rent reminders"),("rp_days_before","เตือนล่วงหน้า (วัน)","Remind before (days)"),
 ("unit_hour","ชั่วโมง","hour"),("unit_day","วัน","day"),("d_yes","ใช่","Yes"),("s_mode_invest","หาผู้ลงทุน","Investor wanted"),
 ("offer_coliving","เช่ารายห้อง (Co-living)","Co-living room"),("offer_desc_coliving","เช่าเป็นห้อง มีพื้นที่ส่วนกลาง","Rent a room with shared spaces"),
 ("offer_space_hourly","เช่าพื้นที่รายชั่วโมง/วัน","Hourly / daily space"),("offer_desc_space_hourly","ถ่ายทำ อีเวนต์ ประชุม co-working — ไม่พักค้างคืน","Shoots, events, meetings, co-working — no overnight stays"),
 ("offer_parking","เช่าที่จอดรถ/โกดัง","Parking / storage"),("offer_desc_parking","ที่จอดรถหรือพื้นที่เก็บของรายเดือน","Monthly parking or storage"),
 ("offer_land_lease","เช่าที่ดินระยะยาว","Long-term land lease"),("offer_desc_land_lease","โซลาร์ฟาร์ม เกษตร — ราคาต่อปี","Solar, farming — priced per year"),
 ("offer_sale_leaseback","ขายแล้วเช่ากลับ","Sale & leaseback"),("offer_desc_sale_leaseback","ขายทรัพย์และเช่าอยู่ต่อ","Sell and keep renting"),
 ("offer_best_offer","รับข้อเสนอราคาสูงสุด","Best offer"),("offer_desc_best_offer","เปิดรับข้อเสนอถึงวันที่กำหนด ไม่ผูกพันจนกว่าจะเซ็นสัญญา","Open to offers until a date — non-binding until a contract is signed"),
 ("offer_investor_wanted","หาผู้ลงทุน (ขายฝาก/จำนอง)","Investor wanted (redeemable sale / mortgage)"),("offer_desc_investor_wanted","ประกาศหาผู้ลงทุนเท่านั้น — แพลตฟอร์มไม่รับเงินแทน","Listing only — the platform never holds money"),
 ("x_rooms_total","จำนวนห้องให้เช่าในทรัพย์นี้","Rooms for rent in this property"),("x_shared_facilities","มีพื้นที่ส่วนกลาง","Shared facilities"),
 ("x_min_hours","ขั้นต่ำ (ชั่วโมง)","Minimum hours"),("x_capacity","รองรับ (คน)","Capacity (people)"),("x_no_overnight","ยืนยัน: ไม่ให้พักค้างคืน","I confirm: no overnight stays"),
 ("x_condo_rule_checked","ยืนยัน: ตรวจข้อบังคับนิติบุคคลแล้วว่าให้คนนอกเช่าที่จอดได้","I confirm: building rules allow outsiders to rent this space"),("x_not_spk","ยืนยัน: ที่ดินไม่ใช่ ส.ป.ก.","I confirm: the land is not ALRO (ส.ป.ก.) land"),
 ("x_leaseback_rent","ค่าเช่ากลับ/เดือน (บาท)","Leaseback rent / month (THB)"),("x_leaseback_months","ระยะเช่ากลับ (เดือน)","Leaseback term (months)"),("x_closes_on","เปิดรับข้อเสนอถึงวันที่","Accepting offers until"),
 ("x_annual_return","ผลตอบแทน/ปี (%)","Return per year (%)"),("x_term_months","ระยะเวลา (เดือน)","Term (months)"),("x_deal_kind","รูปแบบ","Kind"),("x_opt_sale_with_redemption","ขายฝาก","Redeemable sale"),("x_opt_mortgage","จำนอง","Mortgage"),("x_registered","ยืนยัน: จะจดทะเบียนที่สำนักงานที่ดิน","I confirm: it will be registered at the land office"),
 ("flag_coliving_rules","ให้เช่า ≥ 3 ห้อง: ต้องเป็นไปตามประกาศ สคบ. สัญญาเช่า (เงินประกัน/ล่วงหน้า)","3+ rooms: the consumer-protection lease notice applies (deposit/advance)"),
 ("flag_space_hourly_no_stay","พื้นที่รายชั่วโมงห้ามพักค้างคืน — ถ้าพักค้างเข้าข่ายธุรกิจโรงแรม","Hourly spaces must not allow overnight stays — that would be hotel business"),
 ("flag_parking_condo_rule","คอนโดมักห้ามให้คนนอกเช่าที่จอด — ตรวจข้อบังคับนิติฯ","Condos often bar outsiders from renting parking — check the building rules"),
 ("flag_leaseback_written","เช่ากลับต้องทำเป็นหนังสือ และเกิน 3 ปีต้องจดทะเบียน","A leaseback must be in writing, and registered if over 3 years"),
 ("flag_best_offer_nonbinding","เป็นการรับข้อเสนอ ไม่ผูกพันจนกว่าจะเซ็นสัญญา","Offers are non-binding until a contract is signed"),
 ("flag_investor_no_custody","NSpace ไม่รับ/ถือเงินแทน — ขายฝาก/จำนองต้องจดที่สำนักงานที่ดิน และผลตอบแทนตามกฎหมาย","NSpace never holds money — redeemable sales / mortgages must be registered at the land office within legal return limits"),
 ("err_offer_rooms","ระบุจำนวนห้อง","Enter the number of rooms"),("err_offer_no_overnight","ต้องยืนยันว่าไม่ให้พักค้างคืน","You must confirm no overnight stays"),("err_offer_min_hours","ระบุขั้นต่ำ","Enter a minimum"),("err_offer_condo_rule","ต้องยืนยันว่าตรวจข้อบังคับแล้ว","You must confirm you checked the building rules"),
 ("err_offer_not_spk","ที่ ส.ป.ก. ให้เช่าไม่ได้ — ต้องยืนยันว่าไม่ใช่ ส.ป.ก.","ALRO land cannot be leased — confirm it is not ALRO land"),("err_offer_leaseback_rent","ระบุค่าเช่ากลับ","Enter the leaseback rent"),("err_offer_leaseback_months","ระบุระยะเช่ากลับ","Enter the leaseback term"),
 ("err_offer_closes_on","วันปิดรับต้องเป็นวันนี้ถึง 90 วันข้างหน้า","Closing date must be within the next 90 days"),("err_offer_return","ระบุผลตอบแทนต่อปี","Enter the yearly return"),("err_offer_return_cap","ผลตอบแทนเกินเพดานตามกฎหมาย (15%/ปี)","Return exceeds the legal cap (15%/year)"),
 ("err_offer_term","ระบุระยะเวลา","Enter the term"),("err_offer_deal_kind","เลือกขายฝากหรือจำนอง","Choose redeemable sale or mortgage"),("err_offer_registered","ต้องยืนยันว่าจะจดทะเบียนที่สำนักงานที่ดิน","You must confirm registration at the land office"),
])

# ───────────── หน้าผูก LINE แบบ 4 ขั้น (รูปแบบเดียวกับ BestiePOS) ─────────────
many([
 ("al_card_title","แจ้งเตือนทาง LINE","LINE notifications"),
 ("al_s1_title","คัดลอกรหัส","Copy the code"),("al_copy","คัดลอก","Copy"),("al_copied","คัดลอกแล้ว ✓","Copied ✓"),("al_copy_failed","คัดลอกไม่สำเร็จ — พิมพ์รหัสเองได้","Could not copy — type the code instead"),
 ("al_making","กำลังออกรหัส…","Getting your code…"),("al_expires","รหัสหมดอายุเวลา","Code expires at"),
 ("al_s2_title","เพิ่มเพื่อน","Add as a friend"),("al_s2_btn","เปิดหน้าเพิ่มเพื่อน","Open the add-friend page"),
 ("al_s3_title","ส่งรหัสใน LINE","Send the code in LINE"),("al_s3_btn","เปิดแชตและส่งรหัส","Open chat and send the code"),
 ("al_s4_title","รอที่หน้านี้","Wait on this page"),("al_s4_desc","หน้านี้จะเปลี่ยนเป็น \"เชื่อมต่อแล้ว\" เอง ต้องมีแอป LINE ติดตั้งอยู่บนเครื่องนี้","This page turns to \"Connected\" by itself. The LINE app must be installed on this device."),
 ("al_noreply","ส่งรหัสแล้วบอทไม่ตอบกลับ?","Sent the code but the bot did not reply?"),
 ("al_noreply_1","ตรวจว่าเพิ่ม LINE Official Account เป็นเพื่อนแล้ว (ไม่ได้บล็อก)","Check that you added the LINE Official Account and have not blocked it"),
 ("al_noreply_2","ส่งเฉพาะรหัส 8 ตัวอักษร ไม่มีข้อความอื่นปนมา และรหัสต้องยังไม่หมดอายุ","Send only the 8-character code, nothing else, before it expires"),
 ("al_noreply_3","ถ้ายังไม่ได้ ให้กด \"ขอรหัสใหม่\" แล้วลองอีกครั้ง — หรือแจ้งผู้ดูแลตรวจการตั้งค่า webhook","Still stuck? Tap \"New code\" and retry — or ask the admin to check the webhook setup"),
 ("al_no_basic","ผู้ดูแลยังไม่ได้ตั้ง LINE Basic ID — ค้นหา Official Account ใน LINE เองแล้วส่งรหัส","The admin has not set the LINE Basic ID — search the Official Account in LINE and send the code yourself"),
 ("al_connected_desc","เชื่อมต่อ LINE แล้ว — คุณจะได้รับแจ้งเตือนตามที่เลือกด้านล่าง","LINE is connected — you will get the notifications you choose below"),
])
# ───────────── เฟส 9: API พาร์ตเนอร์ · widget ─────────────
many([
 ("navAdminPartners","พาร์ตเนอร์ API","API partners"),("navDevelopers","นักพัฒนา / API","Developers / API"),
 ("pt_desc","Feng Shui as a Service: สร้างพาร์ตเนอร์ ออก/เพิกถอน API key (แสดง key ครั้งเดียว เก็บแค่ hash) ตั้งโควตา ราคา โดเมน widget และออกใบแจ้งหนี้รายเดือน","Feng Shui as a Service: create partners, issue/revoke API keys (shown once, only a hash is stored), set quotas, prices, widget domains and monthly invoices."),
 ("pt_new","พาร์ตเนอร์ใหม่","New partner"),("pt_create","สร้างพาร์ตเนอร์","Create partner"),("pt_name","ชื่อพาร์ตเนอร์","Partner name"),("pt_note","หมายเหตุภายใน","Internal note"),
 ("pt_quota","โควตารวมต่อเดือน (ครั้ง)","Included calls / month"),("pt_hard","เพดานสูงสุด","Hard limit"),("pt_base","ค่าบริการพื้นฐาน/เดือน (บาท)","Base fee / month (THB)"),("pt_overage","ราคาต่อครั้งที่เกินโควตา (บาท)","Price per extra call (THB)"),("pt_rate","จำกัดต่อนาที","Rate limit / minute"),
 ("pt_origins","โดเมนที่ฝัง widget ได้ (https, คั่นบรรทัด/จุลภาค)","Domains allowed to embed the widget (https, one per line)"),
 ("pt_brand_name","ชื่อแบรนด์ใน widget","Widget brand name"),("pt_brand_color","สีหลัก (#RRGGBB)","Primary colour (#RRGGBB)"),("pt_brand_logo","โลโก้ (URL https)","Logo (https URL)"),("pt_powered","แสดง 'Powered by NSpace'","Show 'Powered by NSpace'"),
 ("pt_active","ใช้งานอยู่","Active"),("pt_suspended","ถูกระงับ","Suspended"),("pt_suspend","ระงับพาร์ตเนอร์","Suspend"),("pt_activate","เปิดใช้งานอีกครั้ง","Reactivate"),("pt_edit","แก้ไขการตั้งค่า","Edit settings"),("pt_widget","โทเคน widget (สาธารณะ — ผูกกับโดเมนที่อนุญาต)","Widget token (public — bound to the allowed domains)"),
 ("pt_keys","API key","API keys"),("pt_no_keys","ยังไม่มี key","No keys yet"),("pt_key_label","ชื่อ key","Key label"),("pt_key_create","สร้าง key","Create key"),("pt_key_once","คัดลอก key นี้เดี๋ยวนี้ — จะไม่แสดงอีก","Copy this key now — it will not be shown again."),
 ("pt_revoke","เพิกถอน","Revoke"),("pt_revoked","เพิกถอนแล้ว","revoked"),("pt_last_used","ใช้ล่าสุด","last used"),("pt_never_used","ยังไม่เคยใช้","never used"),
 ("pt_invoices","ใบแจ้งหนี้รายเดือน","Monthly invoices"),("pt_invoice_gen","คำนวณใบแจ้งหนี้เดือนก่อน","Compute last month's invoice"),("pt_issue","ออกใบแจ้งหนี้","Issue"),("pt_mark_paid","บันทึกชำระแล้ว","Mark paid"),
 ("pi_st_draft","ฉบับร่าง","Draft"),("pi_st_issued","ออกแล้ว","Issued"),("pi_st_paid","ชำระแล้ว","Paid"),("pi_st_void","ยกเลิก","Void"),
 ("err_partner_invalid","ข้อมูลพาร์ตเนอร์ไม่ถูกต้อง (ตรวจชื่อ ตัวเลข และเพดาน ≥ โควตา)","Invalid partner data (check name, numbers and hard limit ≥ quota)"),("err_origin_invalid","โดเมนต้องเป็น https และไม่ใช่ IP/localhost","Origins must be https and not an IP/localhost"),
 ("err_key_limit","พาร์ตเนอร์มี key ที่ใช้งานอยู่ครบ 10 อันแล้ว","This partner already has 10 active keys"),("err_invoice_locked","ใบแจ้งหนี้นี้ออกแล้ว แก้ไขไม่ได้","This invoice is already issued and locked"),
 ("dev_desc","API วิเคราะห์ฮวงจุ้ย (schema feng-shui-result.v1) และ widget white-label สำหรับเว็บอสังหาฯ ธนาคาร และนายหน้า","Feng shui analysis API (schema feng-shui-result.v1) and a white-label widget for property sites, banks and agents."),
 ("dev_auth","การยืนยันตัวตน","Authentication"),("dev_auth_desc","ส่ง API key ใน header Authorization: Bearer — key ออกโดย NSpace ให้พาร์ตเนอร์ที่ทำสัญญา เรียกจากเซิร์ฟเวอร์ของคุณเท่านั้น (ห้ามใส่ใน JavaScript ฝั่งผู้ใช้)","Send your API key in the Authorization: Bearer header. Keys are issued by NSpace to contracted partners — call from your server only (never ship it in browser code)."),
 ("dev_analyze","วิเคราะห์ทรัพย์หนึ่งรายการ ใส่ owner (วันเกิด+เพศ) ถ้าต้องการคะแนนเฉพาะบุคคล","Analyse one property. Add owner (birth date + gender) for a personalised score."),
 ("dev_match","คะแนนของผู้ซื้อและสมาชิกครอบครัว (สูงสุด 8 คน) พร้อมสรุปค่าเฉลี่ย/ต่ำสุด","Score for a buyer and household members (up to 8) with average / lowest summary."),
 ("dev_usage","usage คืนยอดเดือนนี้ (ไม่นับโควตา) · health ไม่ต้องใช้ key","usage returns this month's totals (not counted); health needs no key."),
 ("dev_errors","รหัสข้อผิดพลาด","Errors"),("dev_not_billed","คำขอที่ไม่ผ่านการตรวจไม่ถูกนับโควตา","invalid requests are not billed"),("dev_headers","ทุกคำตอบมี X-Request-Id, X-RateLimit-*, และ X-Quota-Used/Included/Hard-Limit","Every response carries X-Request-Id, X-RateLimit-* and X-Quota-Used/Included/Hard-Limit."),
 ("dev_embed","widget ฝังเว็บ (white-label)","Embeddable widget (white-label)"),("dev_embed_desc","ฝังด้วย iframe — โหลดได้เฉพาะหน้าที่อยู่ในโดเมนที่แจ้งไว้ ปรับชื่อ/สี/โลโก้ได้ นับโควตาเดียวกับ API","Embed with an iframe — it loads only on the domains you registered; brand name, colour and logo are configurable; counts against the same quota as the API."),
 ("dev_privacy","ความเป็นส่วนตัว","Privacy"),("dev_privacy_desc","เราไม่บันทึกเนื้อหาคำขอ (วันเกิด เลขที่บ้าน ฯลฯ) — เก็บเฉพาะตัวนับต่อ endpoint ต่อเดือนเพื่อคิดค่าบริการ ผลลัพธ์เป็นความเชื่อ ไม่ใช่ข้อเท็จจริงทางกฎหมาย/โครงสร้าง","We do not store request content (birth dates, house numbers…) — only per-endpoint monthly counters for billing. Results are belief-based, not legal or structural fact."),
 ("dev_flags","รหัส flag ที่ใช้ได้","Accepted flag ids"),
 ("emb_type","ประเภททรัพย์","Property type"),("emb_facing","ทิศหน้าบ้าน","Facing"),("emb_year","ปีที่สร้าง","Year built"),("emb_shape","รูปทรงที่ดิน","Land shape"),("emb_birth","วันเกิดเจ้าของ (ไม่บังคับ)","Owner birth date (optional)"),("emb_gender","เพศ","Gender"),("emb_female","หญิง","Female"),("emb_male","ชาย","Male"),
 ("emb_flags","สภาพแวดล้อม/การจัดวาง","Surroundings & layout"),("emb_go","วิเคราะห์","Analyse"),
])

# ───────────── เฟส 9-C: สถานะระบบ · เหตุละเมิดข้อมูล · ประเมินราคา ─────────────
many([
 ("navAdminStatus","สถานะระบบ","System status"),("navAdminIncidents","เหตุละเมิดข้อมูล (PDPA)","Data incidents (PDPA)"),
 ("sth_desc","ตัวเลขสุขภาพของระบบ — กฎอัตโนมัติ 'เฝ้าระวังระบบ' แจ้งแอดมินเมื่อมีเรื่องผิดปกติ และ /api/health ใช้กับ uptime monitor ภายนอก","System health numbers — the 'health watch' rule alerts admins, and /api/health serves external uptime monitors."),
 ("st_lv_ok","ปกติ","All good"),("st_lv_warn","มีเรื่องที่ควรดู","Needs attention"),("st_lv_crit","วิกฤต","Critical"),
 ("st_cron","งานตามเวลา: นาทีนับจากรอบล่าสุด (-1 = ไม่เคยรัน)","Scheduled job: minutes since last run (-1 = never)"),("st_queue","ข้อความ LINE ที่ค้างคิว","LINE messages queued"),("st_line_halted","LINE หยุดส่ง (1 = หยุด)","LINE halted (1 = halted)"),
 ("st_slips","สลิปรอตรวจเกินกำหนด","Slips waiting past the limit"),("st_ai_errors","AI error ใน 24 ชม.","AI errors in 24h"),("st_incident_overdue","เหตุละเมิดข้อมูลเกิน 72 ชม. ที่ยังไม่แจ้ง สคส.","Data incidents past 72h without PDPC notice"),
 ("st_incident_due_soon","เหตุละเมิดข้อมูลใกล้ครบ 72 ชม.","Data incidents close to 72h"),("st_db_latency","ความหน่วงฐานข้อมูล (มิลลิวินาที)","Database latency (ms)"),("st_verif_pending","คำขอยืนยันรอตรวจ","Verifications pending"),("st_reports_open","รายงานประกาศที่ยังไม่ปิด","Open listing reports"),
 ("st_note","ตัวเลขบางตัวต้องมองคู่กับ /admin/rules (เกณฑ์ปรับได้) และ docs/LAUNCH-CHECKLIST.md","Some numbers should be read with /admin/rules (adjustable thresholds) and docs/LAUNCH-CHECKLIST.md"),
 ("nt_health_alert","ระบบมีเรื่องที่ควรตรวจ — เปิดหน้าสถานะระบบ","The system needs attention — open System status"),
 ("rule_health_watch","เฝ้าระวังระบบ","Health watch"),("rp_queue_max","ข้อความค้างคิวสูงสุด","Max queued messages"),("rp_slip_hours","สลิปรอตรวจเกิน (ชม.)","Slips waiting over (hours)"),
 ("inc9_desc","ทะเบียนเหตุละเมิดข้อมูลส่วนบุคคล: นับถอยหลัง 72 ชม. สำหรับแจ้งสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.) และเจ้าของข้อมูลเมื่อมีความเสี่ยงสูง","Personal-data breach register: a 72-hour countdown to notify the PDPC and, when risk is high, the data subjects."),
 ("inc9_new","บันทึกเหตุใหม่","Log a new incident"),("inc9_no_pii","ห้ามใส่ข้อมูลส่วนบุคคลในรายละเอียด — ใส่เฉพาะลักษณะเหตุ ขอบเขต และจำนวนโดยประมาณ","Do not enter personal data — only the nature, scope and estimated number affected."),
 ("inc9_title","หัวข้อเหตุ","Title"),("inc9_severity","ระดับ","Severity"),("inc9_affected","จำนวนผู้ได้รับผลกระทบโดยประมาณ","Estimated people affected"),("inc9_summary","สรุปเหตุ/สิ่งที่ทำแล้ว","Summary / actions taken"),("inc9_create","บันทึกเหตุ","Log incident"),
 ("inc9_sev_low","ต่ำ","Low"),("inc9_sev_medium","กลาง","Medium"),("inc9_sev_high","สูง","High"),("inc9_sev_critical","วิกฤต","Critical"),
 ("inc9_st_open","เปิดอยู่","Open"),("inc9_st_contained","ควบคุมได้แล้ว","Contained"),("inc9_st_closed","ปิดแล้ว","Closed"),
 ("inc9_done","แจ้ง สคส. แล้ว/ปิดเหตุ","PDPC notified / closed"),("inc9_left","เหลือ","left"),("inc9_overdue","เกินกำหนด","overdue by"),("inc9_hours","ชม.","h"),
 ("inc9_pdpc_done","แจ้ง สคส. แล้ว","PDPC notified"),("inc9_subj_done","แจ้งเจ้าของข้อมูลแล้ว","subjects notified"),
 ("inc9_contain","ควบคุมเหตุได้แล้ว","Mark contained"),("inc9_mark_pdpc","บันทึกว่าแจ้ง สคส. แล้ว","Mark PDPC notified"),("inc9_mark_subj","บันทึกว่าแจ้งเจ้าของข้อมูลแล้ว","Mark subjects notified"),("inc9_close","ปิดเหตุ","Close incident"),
 ("err_incident_invalid","ข้อมูลเหตุไม่ถูกต้อง","Invalid incident data"),("err_incident_closed","เหตุนี้ปิดไปแล้ว","This incident is closed"),
 ("avm_title","ประมาณราคาตลาดเบื้องต้น","Indicative market price"),("avm_basis","จากทรัพย์ประเภทเดียวกันที่ประกาศขาย {n} รายการใน{scope} (ต่อ {unit})","Based on {n} comparable listings for sale in the same {scope} (per {unit})"),
 ("avm_scope_district","เขต/อำเภอเดียวกัน","district"),("avm_scope_province","จังหวัดเดียวกัน","province"),
 ("avm_pos_below","ราคาประกาศต่ำกว่าช่วงที่ประมาณ","Asking price is below the indicated range"),("avm_pos_within","ราคาประกาศอยู่ในช่วงที่ประมาณ","Asking price is within the indicated range"),("avm_pos_above","ราคาประกาศสูงกว่าช่วงที่ประมาณ","Asking price is above the indicated range"),
 ("avm_conf_low","ความเชื่อมั่นต่ำ (ตัวอย่างน้อย)","low confidence (few comparables)"),("avm_conf_medium","ความเชื่อมั่นปานกลาง","medium confidence"),("avm_conf_high","ความเชื่อมั่นสูง","high confidence"),
 ("avm_disclaimer","ประมาณจากราคาประกาศในระบบ ไม่ใช่ราคาซื้อขายจริง และไม่ใช่การประเมินโดยผู้ประเมินที่ได้รับอนุญาต — ใช้ประกอบการตัดสินใจเท่านั้น","Estimated from asking prices on the platform — not transaction prices and not a licensed valuation. For guidance only."),
])


# ───────────── เฟส 9: พูดแทนพิมพ์ + อวตารบนหน้าทรัพย์ ─────────────
many([
 ("vc_start","พูดแทนการพิมพ์","Speak instead of typing"),
 ("vc_stop","หยุดฟัง","Stop listening"),
 ("vc_starting","กำลังเปิดไมโครโฟน…","Opening microphone…"),
 ("vc_listening","กำลังฟัง… พูดได้เลย","Listening… go ahead"),
 ("vc_denied","ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — เปิดสิทธิ์ในการตั้งค่าเบราว์เซอร์","Microphone blocked — allow it in your browser settings"),
 ("vc_nospeech","ไม่ได้ยินเสียง ลองพูดอีกครั้ง","Didn't hear anything — try again"),
 ("vc_nomic","ไม่พบไมโครโฟน","No microphone found"),
 ("vc_network","บริการแปลงเสียงเป็นข้อความใช้งานไม่ได้ในขณะนี้","Speech recognition is unavailable right now"),
 ("vc_note","การพูดถูกแปลงเป็นข้อความโดยเบราว์เซอร์ของคุณ (เบราว์เซอร์บางตัวส่งเสียงให้ผู้ให้บริการของตนประมวลผล) — NSpace ไม่บันทึกเสียง","Speech is turned into text by your browser (some browsers send the audio to their own provider). NSpace does not record audio."),
 ("av_title","อวตาร AI ผู้ช่วยพาชม","AI avatar guide"),
 ("av_desc","คุยกับอวตาร AI ด้วยเสียงหรือพิมพ์ได้ — ข้อมูลที่อวตารพูดอาจไม่ตรงกับประกาศ ตรวจรายละเอียดจากหน้านี้เสมอ","Talk to the AI avatar by voice or text. What it says may differ from this listing — always check the details on this page."),
 ("av_start","เริ่มคุยกับอวตาร","Start talking to the avatar"),
 ("av_fallback_title","ห้องอวตารยังไม่พร้อม — ถามผู้ช่วย AI แทน","The avatar room isn't ready — ask the AI assistant instead"),
 ("av_ask_placeholder","ถามเกี่ยวกับทรัพย์นี้ เช่น เหมาะกับครอบครัวไหม","Ask about this property, e.g. is it good for a family?"),
 ("av_ask_send","ถามผู้ช่วย AI","Ask the AI assistant"),
 ("av_ask_login","เข้าสู่ระบบเพื่อถามผู้ช่วย AI","Sign in to ask the AI assistant"),
 ("av_ask_label","คำถามถึงผู้ช่วย AI","Question for the AI assistant"),
 ("f_title_zh","ชื่อประกาศ (จีนตัวย่อ — ไม่บังคับ)","Listing title (Simplified Chinese — optional)"),
 ("f_desc_zh","รายละเอียด (จีนตัวย่อ — ไม่บังคับ)","Description (Simplified Chinese — optional)"),
 ("aw_to_zh","แปลเป็นจีน (AI)","Translate to Chinese (AI)"),
 ("s_relax_title","ไม่พบทรัพย์ที่ตรงทุกเงื่อนไข — ลองผ่อนเงื่อนไขนี้:","No match for every condition — try relaxing one:"),
 ("s_relax_drop","ไม่ใช้","Drop"),("s_items","รายการ","listings"),
 ("s_relax_mode","ซื้อ/เช่า","buy/rent"),("s_relax_type","ประเภททรัพย์","property type"),("s_relax_province","จังหวัด","province"),
 ("s_relax_budget","งบประมาณ","budget"),("s_relax_beds","ห้องนอน","bedrooms"),("s_relax_q","คำค้น","keywords"),
 ("s_relax_source","แหล่งที่มา","source"),("s_relax_match","คะแนนฮวงจุ้ยขั้นต่ำ","minimum feng shui score"),
])

# กันชื่อคีย์ซ้ำข้ามไฟล์ (ไฟล์หลังจะเขียนทับไฟล์ก่อนแบบเงียบ ๆ — เคยทำให้ปุ่ม "ส่ง" กลายเป็น "ลงนามและส่งให้ผู้เช่า")
_p34 = set(re.findall(r'\("([A-Za-z0-9_]+)"\s*,', pathlib.Path("scripts/dict-p34.py").read_text(encoding="utf-8")))
_dup = sorted(t[0] for t in T if t[0] in _p34)
assert not _dup, "คีย์ซ้ำกับ dict-p34.py: " + ", ".join(_dup)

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

out = "// สร้างอัตโนมัติจาก scripts/dict-p78.py — อย่าแก้ไฟล์นี้ตรง ๆ\n" + emit("thP78", 1) + "\n\n" + emit("enP78", 2) + "\n"
pathlib.Path("src/lib/i18n/dict-p78.ts").write_text(out, encoding="utf-8")
print(len(T), "keys")
