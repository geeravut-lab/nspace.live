#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-p78.ts (เฟส 7–8) จากตารางสามช่อง (key, ไทย, English)
# ใช้: python3 scripts/dict-p78.py   (แก้ข้อความที่ไฟล์นี้ แล้วรันใหม่)
import json, pathlib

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
