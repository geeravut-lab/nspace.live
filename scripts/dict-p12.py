#!/usr/bin/env python3
# สร้าง src/lib/i18n/dict-p12.ts (เฟส 12: เครื่องมือสินเชื่อ m12_ + บริการ s12_) + scripts/zh/zh9.json จากตารางสี่ช่อง (key, ไทย, English, 中文)
# ใช้: python3 scripts/dict-p12.py && python3 scripts/dict-zh.py
import json, pathlib

T = []
def add(key, th, en, zh): T.append((key, th, en, zh))
def many(rows):
    for r in rows: add(*r)

# ───────── ชุดเล็ก: เครื่องมือ "วางแผนการเงินบ้านหลังใหม่" ─────────
many([
 ("m12_title","วางแผนการเงินบ้านหลังใหม่","Plan your new home finances","规划您的新房资金"),
 ("m12_title_condo","วางแผนการเงินคอนโดหลังใหม่","Plan your new condo finances","规划您的新公寓资金"),
 ("m12_title_land","วางแผนการเงินซื้อที่ดิน","Plan your land purchase finances","规划您的购地资金"),
 ("m12_title_commercial","วางแผนการเงินอาคาร/พื้นที่เชิงพาณิชย์","Plan your commercial property finances","规划您的商业物业资金"),
 ("m12_title_generic","วางแผนการเงินทรัพย์สินนี้","Plan the finances for this property","规划这处房产的资金"),
 ("m12_monthly","ค่างวดโดยประมาณ","Est. monthly repayment","预计月供"),
 ("m12_per_month","/เดือน","/ mo","/月"),
 ("m12_split_title","สัดส่วนเงินต้นและดอกเบี้ยของค่างวด","Principal vs interest in each repayment","每期还款中本金与利息的占比"),
 ("m12_pick_month","ดูงวดที่","Repayment no.","查看第几期"),
 ("m12_month_n","งวดที่ {n}","Repayment {n}","第 {n} 期"),
 ("m12_principal","เงินต้น","Principal","本金"),
 ("m12_interest","ดอกเบี้ย","Interest","利息"),
 ("m12_balance_after","เงินกู้คงเหลือหลังงวดนี้","Loan left after this repayment","本期后剩余贷款"),
 ("m12_upfront","เงินก้อนแรกที่ต้องมี","Upfront costs","前期需准备的资金"),
 ("m12_down","เงินดาวน์","Downpayment","首付"),
 ("m12_loan_ltv","วงเงินกู้ (LTV {n}%)","Loan amount (LTV {n}%)","贷款额度（贷款成数 {n}%）"),
 ("m12_mfee","ค่าจดจำนอง (ประมาณ)","Mortgage registration fee (est.)","抵押登记费（估算）"),
 ("m12_tfee","ค่าโอนฝั่งผู้ซื้อ (ประมาณ — แบ่งกับผู้ขายตามตกลง)","Buyer's share of the transfer fee (est. — negotiable with the seller)","买方承担的过户费（估算 — 可与卖方协商）"),
 ("m12_upfront_total","รวมเงินก้อนแรกโดยประมาณ","Estimated total upfront","前期资金合计（估算）"),
 ("m12_loan_amount","วงเงินกู้ (บาท)","Loan amount (THB)","贷款额度（泰铢）"),
 ("m12_recalc","คำนวณใหม่","Calculate again","重新计算"),
 ("m12_chart_balance","เงินกู้คงเหลือรายปี","Loan balance by year","每年剩余贷款"),
 ("m12_chart_cum","เงินต้นสะสม เทียบ ดอกเบี้ยสะสม","Cumulative principal vs interest","累计本金与累计利息"),
 ("m12_year_n","ปีที่ {n}","Year {n}","第 {n} 年"),
 ("m12_cmp_rate","เทียบอัตราดอกเบี้ย","Compare interest rates","比较利率"),
 ("m12_cmp_years","เทียบระยะเวลาผ่อน","Compare loan terms","比较还款年限"),
 ("m12_col_rate","ดอกเบี้ย","Rate","利率"),
 ("m12_col_years","ระยะเวลา","Term","年限"),
 ("m12_col_monthly","ผ่อน/เดือน","Monthly","月供"),
 ("m12_col_total_int","ดอกเบี้ยรวม","Total interest","利息合计"),
 ("m12_years_n","{n} ปี","{n} yrs","{n} 年"),
 ("m12_afford_title","ผ่อนไหวไหม (ประมาณการ)","Can you afford it? (estimate)","负担得起吗（估算）"),
 ("m12_income","รายได้ต่อเดือน (บาท)","Monthly income (THB)","月收入（泰铢）"),
 ("m12_afford_pct","ค่างวดคิดเป็น {pct}% ของรายได้","The repayment is {pct}% of your income","月供占收入的 {pct}%"),
 ("m12_afford_good","สบาย (ไม่เกิน 30%)","Comfortable (up to 30%)","轻松（不超过 30%）"),
 ("m12_afford_caution","เริ่มตึง (30–40%)","Getting tight (30–40%)","略紧张（30–40%）"),
 ("m12_afford_high","หนักเกินไป (เกิน 40%)","Too heavy (over 40%)","压力过大（超过 40%）"),
 ("m12_afford_need","รายได้ที่ควรมีเพื่อให้ค่างวดไม่เกิน 40%: ฿{n}","Income needed to keep the repayment within 40%: ฿{n}","月供不超过 40% 所需收入：฿{n}"),
 ("m12_afford_note","แนวทางทั่วไป ไม่ใช่เกณฑ์ของธนาคาร (ธนาคารดูหนี้อื่นและรายได้ที่พิสูจน์ได้ด้วย) · รายได้ที่กรอกไม่ถูกส่งไปที่เซิร์ฟเวอร์","A general guide, not a bank's rule (banks also look at other debts and provable income) · the income you type never leaves your device","仅为一般参考，并非银行标准（银行还会考虑其他债务和可证明收入）· 您输入的收入不会上传到服务器"),
 ("m12_disclaimer","ประมาณการจากดอกเบี้ยคงที่ ไม่ใช่คำขอสินเชื่อหรือข้อเสนอของสถาบันการเงิน ดอกเบี้ยและค่าธรรมเนียมจริงต่างกันตามธนาคาร","An estimate at a fixed rate — not a loan application or an offer from a lender. Real rates and fees differ by bank","按固定利率估算，不构成贷款申请或金融机构报价。各银行实际利率和费用不同"),
 ("m12_open_full","เปิดเครื่องคำนวณเต็ม","Open the full calculator","打开完整计算器"),
 ("m12_more","ดูตารางผ่อน เทียบดอกเบี้ย และผ่อนไหวไหม","Repayment charts, rate comparison and affordability","查看还款图表、利率比较与负担能力"),
 ("m12_sr_balance","กราฟเงินกู้คงเหลือ: เริ่ม ฿{start} จบที่ ฿0 ในปีที่ {end}","Chart: loan balance falls from ฿{start} to ฿0 by year {end}","图表：贷款余额从 ฿{start} 降至 ฿0（第 {end} 年）"),
 ("m12_sr_cum","กราฟสะสม: ดอกเบี้ยรวม ฿{int} เงินต้นรวม ฿{prin}","Chart: total interest ฿{int}, total principal ฿{prin}","图表：利息合计 ฿{int}，本金合计 ฿{prin}"),
])

# ───────── ส่วนต่อไป (บริการ s12_) จะเพิ่มด้านล่างนี้ ─────────
exec(open("scripts/dict-p12-services.py", encoding="utf-8").read())
exec(open("scripts/dict-p12-sections.py", encoding="utf-8").read())

seen=set()
for t in T:
    assert t[0] not in seen, "duplicate key "+t[0]
    seen.add(t[0])
    assert all(isinstance(x, str) and x.strip() for x in t[:3]), t
def ts_str(s): return json.dumps(s, ensure_ascii=False)
def emit(name, idx):
    lines = [f"export const {name} = {{"]
    for t in T: lines.append(f"  {t[0]}: {ts_str(t[idx])},")
    lines.append("} as const;")
    return "\n".join(lines)
out = "// สร้างอัตโนมัติจาก scripts/dict-p12.py — อย่าแก้ไฟล์นี้ตรง ๆ\n" + emit("thP12", 1) + "\n\n" + emit("enP12", 2) + "\n"
pathlib.Path("src/lib/i18n/dict-p12.ts").write_text(out, encoding="utf-8")
pathlib.Path("scripts/zh/zh9.json").write_text(json.dumps({t[0]: t[3] for t in T if t[3].strip()}, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(T), "keys")
