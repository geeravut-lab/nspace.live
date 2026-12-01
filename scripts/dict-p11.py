#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-p11.ts (เฟส 11 สถิติพฤติกรรม) + scripts/zh/zh8.json จากตารางสี่ช่อง (key, ไทย, English, 中文)
# ใช้: python3 scripts/dict-p11.py && python3 scripts/dict-zh.py   (คีย์ทั้งหมดขึ้นต้น u11_ กันชนกับไฟล์อื่น)
import json, pathlib

T = []
def add(key, th, en, zh): T.append((key, th, en, zh))
def many(rows):
    for r in rows: add(*r)

many([
 ("u11_tab_overview","ภาพรวม","Overview","概览"),
 ("u11_tab_usage","การใช้งานของลูกค้า","Customer usage","客户使用情况"),
 ("u11_tab_market","ประสิทธิภาพตลาด","Market performance","市场表现"),
 ("u11_usage_title","สถิติการใช้งานของลูกค้า","Customer usage statistics","客户使用统计"),
 ("u11_usage_desc","จัดอันดับเมนู ทรัพย์ ประเภททรัพย์ รูปแบบข้อเสนอ และเครื่องมือที่ลูกค้าสนใจ — เรียงมาก→น้อย หรือ น้อย→มาก ได้ทุกตาราง","Rank the menus, listings, property types, offer types and tools customers care about — sort high→low or low→high on every table","按菜单、房源、房产类型、报价方式和工具的关注度排名 — 每个表都可按从高到低或从低到高排序"),
 ("u11_privacy_note","ข้อมูลเป็นแบบไม่ระบุตัวตน: ไม่เก็บ IP คุกกี้ หรือเนื้อหาที่ผู้ใช้พิมพ์ · ผู้เยี่ยมชมที่ยังไม่ล็อกอินนับเป็น \"ผู้เยี่ยมชม\" · ไม่นับบอทและทีมงาน/แอดมิน · เก็บ 13 เดือนแล้วลบอัตโนมัติ · แอดมินเห็นเฉพาะยอดรวม","Anonymous data: no IP, cookies or typed content · logged-out visitors count as \"guests\" · bots and staff/admins are excluded · kept 13 months then deleted automatically · admins see totals only","匿名数据：不记录 IP、Cookie 或输入内容 · 未登录访客计为“访客” · 不统计机器人和员工/管理员 · 保留 13 个月后自动删除 · 管理员仅可查看汇总"),
 ("u11_range","ช่วงเวลา","Period","时间范围"),
 ("u11_days_n","{n} วัน","{n} days","{n} 天"),
 ("u11_sort","เรียงลำดับ","Sort","排序"),
 ("u11_sort_desc","มาก → น้อย","High → low","从高到低"),
 ("u11_sort_asc","น้อย → มาก","Low → high","从低到高"),
 ("u11_csv","ส่งออก CSV","Export CSV","导出 CSV"),
 ("u11_empty","ยังไม่มีข้อมูลในช่วงนี้","No data in this period yet","此期间暂无数据"),
 ("u11_hits","ครั้ง","Times","次数"),
 ("u11_users","ผู้ใช้ที่ล็อกอิน","Signed-in users","已登录用户"),
 ("u11_guests","ผู้เยี่ยมชม","Guests","访客"),
 ("u11_menu","เมนู","Menu","菜单"),
 ("u11_tool","เครื่องมือ","Tool","工具"),
 ("u11_listing","ทรัพย์","Listing","房源"),
 ("u11_type","ประเภททรัพย์","Property type","房产类型"),
 ("u11_offer","รูปแบบข้อเสนอ","Offer type","报价方式"),
 ("u11_province","จังหวัด","Province","省份"),
 ("u11_mode","โหมด","Mode","模式"),
 ("u11_band","ช่วงราคา","Price band","价格区间"),
 ("u11_views","เข้าชม","Views","浏览"),
 ("u11_impr","แสดงในผลค้นหา","Impressions","展示次数"),
 ("u11_ctr","CTR (ดู÷แสดง)","CTR (views÷impr.)","点击率（浏览÷展示）"),
 ("u11_saves","บันทึก","Saves","收藏"),
 ("u11_saves7","บันทึก 7 วัน","Saves 7d","7 天收藏"),
 ("u11_chats","แชต","Chats","聊天"),
 ("u11_viewings","นัดชม","Viewings","看房预约"),
 ("u11_offers","เสนอราคา","Offers","报价"),
 ("u11_searches","ครั้งที่ค้นหา","Searches","搜索次数"),
 ("u11_supply","ทรัพย์ที่เผยแพร่","Published listings","在售房源"),
 ("u11_score","คะแนนความสนใจ","Interest score","关注度得分"),
 ("u11_a_title","A. เมนูที่ลูกค้าใช้","A. Menus customers use","A. 客户使用的菜单"),
 ("u11_b_title","B. ทรัพย์ที่ถูกเปิดดู","B. Listings viewed","B. 被浏览的房源"),
 ("u11_b_note","เรียงตามยอดเข้าชม · นับเข้าชม 1 ครั้งต่อทรัพย์ต่อวันต่อเบราว์เซอร์ ไม่นับเจ้าของ · แสดงเฉพาะทรัพย์ที่เคยเผยแพร่ · การแสดงในผลค้นหาเริ่มเก็บตั้งแต่เปิดใช้ระบบนี้ จึงแสดง CTR เป็น — เมื่อข้อมูลการแสดงยังไม่ครบ (ดู > แสดง)","Sorted by views · one view per listing per day per browser, owners excluded · only listings that were ever published · impressions are only collected since this feature went live, so CTR shows — while impressions are incomplete (views > impressions)","按浏览量排序 · 同一浏览器每天每个房源计 1 次，不含业主 · 仅限曾发布过的房源 · 展示次数自本功能上线后才开始记录，因此在展示数据不完整（浏览 > 展示）时点击率显示为 —"),
 ("u11_c_title","C. ประเภททรัพย์ที่คนสนใจ","C. Property types people care about","C. 人们关注的房产类型"),
 ("u11_c_note","คะแนน = เข้าชม + บันทึก×3 + แชต×5 + นัดชม×8 + เสนอราคา×10 (ยิ่งใกล้การตัดสินใจ น้ำหนักยิ่งมาก)","Score = views + saves×3 + chats×5 + viewings×8 + offers×10 (the closer to a decision, the heavier)","得分 = 浏览 + 收藏×3 + 聊天×5 + 预约×8 + 报价×10（越接近决策权重越高）"),
 ("u11_d_title","D. รูปแบบข้อเสนอที่คนสนใจ","D. Offer types people care about","D. 人们关注的报价方式"),
 ("u11_d_note","ทรัพย์ที่มีหลายรูปแบบถูกนับให้ครบทุกรูปแบบ (ค่าประมาณ) ส่วนจำนวนเสนอราคานับตามรูปแบบที่ผู้ซื้อเลือกจริง","Listings with several offer types count toward each (an estimate); the offers column counts the type the buyer actually chose","有多种报价方式的房源会在每种方式下各计一次（估算）；报价数按买家实际选择的方式统计"),
 ("u11_e_title","E. เครื่องมือที่คนสนใจ","E. Tools people care about","E. 人们关注的工具"),
 ("u11_e_note","นับเมื่อผู้ใช้กดใช้เครื่องมือจริง (คีย์เดียวกันในเบราว์เซอร์เดียวกันภายใน 10 นาทีนับครั้งเดียว)","Counted when a user actually uses the tool (the same tool in the same browser within 10 minutes counts once)","用户实际使用工具时计数（同一浏览器 10 分钟内同一工具只计 1 次）"),
 ("u11_market_title","ประสิทธิภาพตลาดและช่องว่างอุปทาน","Market performance and supply gaps","市场表现与供给缺口"),
 ("u11_market_desc","ใช้ตัดสินใจว่าควรหาทรัพย์แบบไหน ที่ไหน ช่วงราคาใดมาใส่ในระบบ และปรับเกณฑ์รับทรัพย์","Use it to decide which listings to source — what kind, where and in which price band — and to tune listing criteria","用于决定应引入什么类型、哪个地区、哪个价格区间的房源，并调整房源收录标准"),
 ("u11_f1_title","F1. ค้นแล้วไม่พบ และช่องว่างอุปทาน–อุปสงค์","F1. Zero-result searches and supply–demand gaps","F1. 无结果搜索与供需缺口"),
 ("u11_f1_note","ค้นหา = การค้นที่มีเงื่อนไขอย่างน้อย 1 อย่าง · \"ไม่พบ\" = ผลลัพธ์ 0 รายการ · ค้น/ทรัพย์ = จำนวนค้นต่อทรัพย์ที่ตรงเงื่อนไขเดียวกัน (สูง = ขาดอุปทาน)","A search = at least one filter · \"zero\" = 0 results · searches/listing = searches per matching listing (high = supply is short)","搜索 = 至少带一个筛选条件 · “无结果” = 结果为 0 · 搜索/房源 = 每个匹配房源对应的搜索数（高 = 供给不足）"),
 ("u11_zero","ค้นแล้วไม่พบ","Zero results","无结果"),
 ("u11_per_listing","ค้น/ทรัพย์","Searches/listing","搜索/房源"),
 ("u11_f2_title","F2–F3. ประสิทธิภาพรายทรัพย์: แสดง → ดู (CTR) → บันทึก","F2–F3. Listing performance: impressions → views (CTR) → saves","F2–F3. 房源表现：展示 → 浏览（点击率）→ 收藏"),
 ("u11_f4_title","F4. ลำดับขั้นการตัดสินใจ (ดู → บันทึก → แชต → นัดชม → เสนอราคา → ปิดการขาย)","F4. Decision funnel (views → saves → chats → viewings → offers → closed)","F4. 决策漏斗（浏览 → 收藏 → 聊天 → 预约 → 报价 → 成交）"),
 ("u11_f4_by_type","แยกตามประเภททรัพย์","By property type","按房产类型"),
 ("u11_f4_by_province","แยกตามจังหวัด","By province","按省份"),
 ("u11_closed","ปิดการขาย/เช่า","Closed","已成交"),
 ("u11_f5_title","F5. คุณภาพการตอบของเจ้าของ และความเร็วของตลาด","F5. Owner response quality and market speed","F5. 业主响应质量与市场速度"),
 ("u11_f5_chats","แชตที่เริ่ม","Chats started","发起的聊天"),
 ("u11_f5_reply_rate","เจ้าของตอบกลับ","Owner replied","业主回复率"),
 ("u11_f5_median","เวลาตอบแรก (มัธยฐาน นาที)","First reply (median, min)","首次回复（中位数，分钟）"),
 ("u11_f5_1h","ตอบภายใน 1 ชม.","Within 1 h","1 小时内"),
 ("u11_f5_24h","ตอบภายใน 24 ชม.","Within 24 h","24 小时内"),
 ("u11_f5_published","ทรัพย์ที่เผยแพร่ในช่วงนี้","Listings published in period","本期发布的房源"),
 ("u11_f5_with_lead","มีผู้สนใจติดต่อแล้ว","With a lead","已有咨询"),
 ("u11_f5_lead7","มีผู้สนใจภายใน 7 วัน","Lead within 7 days","7 天内有咨询"),
 ("u11_f5_days_lead","เฉลี่ยกี่วันถึงผู้สนใจคนแรก","Avg days to first lead","首个咨询的平均天数"),
 ("u11_f5_days_close","เฉลี่ยกี่วันถึงปิดการขาย/เช่า","Avg days to close","平均成交天数"),
 ("u11_f5_note","ปิดการขาย/เช่า = สถานะ ขายแล้ว/เช่าแล้ว (ใช้วันที่แก้ไขล่าสุดเป็นวันปิด จึงเป็นค่าประมาณ)","Closed = status sold/rented (the last edit date is used as the closing date, so it is an estimate)","已成交 = 状态为已售/已租（以最后编辑日期作为成交日，因此为估算值）"),
 ("u11_f6_title","F6. ป้ายยืนยันและจำนวนรูป ส่งผลต่อการติดต่ออย่างไร","F6. How verification badges and photo count affect enquiries","F6. 认证标识和照片数量如何影响咨询"),
 ("u11_f6_note","อัตราติดต่อ = (แชต + นัดชม) ต่อ 100 ครั้งที่เข้าชม · ใช้กำหนดเกณฑ์รับทรัพย์ (เช่น ต้องมีกี่รูป ควรยืนยันโฉนดก่อน)","Enquiry rate = (chats + viewings) per 100 views · use it to set listing criteria (e.g. minimum photos, verify the title deed first)","咨询率 = 每 100 次浏览的（聊天 + 预约）数 · 用于制定收录标准（如最少照片数、先验证地契）"),
 ("u11_dim","มิติ","Dimension","维度"),
 ("u11_bucket","กลุ่ม","Group","分组"),
 ("u11_listings_n","จำนวนทรัพย์","Listings","房源数"),
 ("u11_avg_views","เข้าชมเฉลี่ย/ทรัพย์","Avg views/listing","平均浏览/房源"),
 ("u11_leads","ติดต่อ","Enquiries","咨询"),
 ("u11_lead_rate","อัตราติดต่อ/100 ดู","Enquiries/100 views","咨询率/100 浏览"),
 ("u11_dim_verified","ป้ายยืนยันโฉนด","Title-deed badge","地契认证"),
 ("u11_dim_photos","จำนวนรูป","Photo count","照片数量"),
 ("u11_b_verified","ยืนยันแล้ว","Verified","已认证"),
 ("u11_b_unverified","ยังไม่ยืนยัน","Not verified","未认证"),
 ("u11_b_p0_3","0–3 รูป","0–3 photos","0–3 张"),
 ("u11_b_p4_9","4–9 รูป","4–9 photos","4–9 张"),
 ("u11_b_p10_plus","10 รูปขึ้นไป","10+ photos","10 张以上"),
 ("u11_band_any","ไม่ระบุ","Any","不限"),
 ("u11_band_b0","ต่ำกว่า 1 ล้าน","< THB 1M","低于 100 万"),
 ("u11_band_b1","1–2 ล้าน","THB 1–2M","100–200 万"),
 ("u11_band_b2","2–3 ล้าน","THB 2–3M","200–300 万"),
 ("u11_band_b3","3–5 ล้าน","THB 3–5M","300–500 万"),
 ("u11_band_b4","5–10 ล้าน","THB 5–10M","500–1000 万"),
 ("u11_band_b5","10 ล้านขึ้นไป","THB 10M+","1000 万以上"),
 ("u11_band_r0","ต่ำกว่า 10,000/เดือน","< 10,000/mo","低于 1 万/月"),
 ("u11_band_r1","10,000–20,000/เดือน","10,000–20,000/mo","1–2 万/月"),
 ("u11_band_r2","20,000–40,000/เดือน","20,000–40,000/mo","2–4 万/月"),
 ("u11_band_r3","40,000–80,000/เดือน","40,000–80,000/mo","4–8 万/月"),
 ("u11_band_r4","80,000/เดือนขึ้นไป","80,000+/mo","8 万/月以上"),
 ("u11_mode_buy","ซื้อ","Buy","购买"),
 ("u11_mode_rent","เช่า","Rent","租赁"),
 ("u11_mode_invest","ลงทุน","Invest","投资"),
 ("u11_mode_any","ไม่ระบุ","Any","不限"),
 ("u11_any","ทั้งหมด","All","全部"),
 ("u11_unknown","ไม่ระบุ","Unknown","未知"),
 ("u11_tool_calc_mortgage","เครื่องคำนวณ: ผ่อนบ้าน","Calculator: mortgage","计算器：房贷"),
 ("u11_tool_calc_transfer","เครื่องคำนวณ: ค่าโอน","Calculator: transfer costs","计算器：过户费"),
 ("u11_tool_calc_yield","เครื่องคำนวณ: ผลตอบแทนค่าเช่า","Calculator: rental yield","计算器：租金收益"),
 ("u11_tool_calc_rvb","เครื่องคำนวณ: เช่า vs ซื้อ","Calculator: rent vs buy","计算器：租 vs 买"),
 ("u11_tool_auspicious","ฤกษ์โอน/เข้าอยู่","Auspicious dates","过户/入住吉日"),
 ("u11_tool_compare","เปรียบเทียบทรัพย์","Compare listings","房源对比"),
 ("u11_tool_compass_listing","เข็มทิศ: ตรวจทิศหน้าบ้านที่หน้าทรัพย์","Compass: facing check on a listing","指南针：房源朝向核对"),
 ("u11_tool_compass_tool","เข็มทิศ: เครื่องมือวัดทิศ","Compass: direction tool","指南针：测向工具"),
 ("u11_tool_compass_owner","เข็มทิศ: ตอนลงประกาศ (เจ้าของ)","Compass: while listing (owner)","指南针：发布房源时（业主）"),
 ("u11_tool_ai_assistant","ผู้ช่วย AI","AI assistant","AI 助手"),
 ("u11_tool_ai_nl_search","AI ค้นหาด้วยประโยค","AI plain-words search","AI 自然语言搜索"),
 ("u11_tool_ai_analysis","AI วิเคราะห์ทรัพย์","AI listing analysis","AI 房源分析"),
 ("u11_tool_ai_write","AI เขียนรายละเอียด (เจ้าของ)","AI description writer (owner)","AI 撰写描述（业主）"),
 ("u11_tool_ai_translate","AI แปลภาษา (เจ้าของ)","AI translation (owner)","AI 翻译（业主）"),
 ("u11_tool_avatar_open","อวตาร AI ผู้ช่วยพาชม","AI tour-guide avatar","AI 导览虚拟形象"),
 ("u11_tool_live_watch","ไลบ์พาชมทรัพย์ (กดเข้าร่วม)","Live tour (joined)","直播看房（加入）"),
 ("u11_tool_expert_open","ปรึกษาซินแส (เปิดโปรไฟล์)","Feng shui expert (profile opened)","风水师咨询（查看资料）"),
 ("u11_tool_fs_report","รายงานฮวงจุ้ยของทรัพย์","Listing feng shui report","房源风水报告"),
 ("u11_tool_match_profile","โปรไฟล์ฮวงจุ้ยผู้ซื้อ (บันทึก)","Buyer feng shui profile (saved)","买家风水档案（已保存）"),
])
# เปลี่ยนคำผิด "ไลบ์" → "ไลฟ์"
T = [(k, th.replace("ไลบ์", "ไลฟ์"), en, zh) for (k, th, en, zh) in T]

seen=set()
for t in T:
    assert t[0] not in seen, "duplicate key "+t[0]
    seen.add(t[0])
def ts_str(s): return json.dumps(s, ensure_ascii=False)
def emit(name, idx):
    lines = [f"export const {name} = {{"]
    for t in T: lines.append(f"  {t[0]}: {ts_str(t[idx])},")
    lines.append("} as const;")
    return "\n".join(lines)
out = "// สร้างอัตโนมัติจาก scripts/dict-p11.py — อย่าแก้ไฟล์นี้ตรง ๆ\n" + emit("thP11", 1) + "\n\n" + emit("enP11", 2) + "\n"
pathlib.Path("src/lib/i18n/dict-p11.ts").write_text(out, encoding="utf-8")
pathlib.Path("scripts/zh/zh8.json").write_text(json.dumps({t[0]: t[3] for t in T}, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(T), "keys")
