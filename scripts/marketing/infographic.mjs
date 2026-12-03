// Infographic NSpace 3 หน้า (A4) — ใช้: node scripts/marketing/infographic.mjs <โฟลเดอร์ภาพหน้าจอ> <โฟลเดอร์ผลลัพธ์>
// ภาพหน้าจอจากระบบจริง (ข้อมูลเดโม) ถ่ายด้วย 390×844 ที่ DPR 2 — รูปทรัพย์จาก scripts/demo/assets
import { ROOT, icon as I, prepAssets, phone, pageHtml, render } from "./lib.mjs";
import { join } from "node:path";

const [shots, outDir] = [process.argv[2], process.argv[3]];
const work = join(outDir, "work");
const A = await prepAssets(work, { shots, assets: `${ROOT}/scripts/demo/assets` });
const img = (k) => `file://${A[k]}`;
const feat = (ic, tone, title, desc) => `<div class="card" style="display:flex;gap:12px;padding:13px 14px"><div class="ic ${tone}">${I(ic, 21)}</div><div><div class="ft">${title}</div><div class="fd">${desc}</div></div></div>`;
const row = (ic, tone, title, desc) => `<div style="display:flex;gap:11px;align-items:flex-start;padding:4.5px 0"><div class="ic ${tone}" style="width:36px;height:36px">${I(ic, 18)}</div><div><div class="ft" style="font-size:13.5px">${title}</div><div class="fd">${desc}</div></div></div>`;
const sec = (n, t) => `<div class="sec"><div class="n">${n}</div><h2>${t}</h2><div class="rule"></div></div>`;
const chip = (ic, t) => `<span class="chip"><span class="i">${I(ic, 14)}</span>${t}</span>`;
const slimHead = (t, sub) => `<header class="hero" style="height:136px;padding:30px 44px 0"><div class="dots"></div><img src="${img("logo-mark-transparent")}" style="position:absolute;right:40px;top:22px;height:84px;opacity:.95"><div class="serif" style="position:relative;font-size:25px;font-weight:700;line-height:1.25;max-width:640px">${t}</div><div style="position:relative;margin-top:6px;font-size:12.5px;color:#c9d3db;max-width:600px">${sub}</div></header>`;

/* ───────── หน้า 1 ───────── */
const p1 = `<section class="page">
<header class="hero" style="height:404px;padding:30px 44px 0;background:linear-gradient(100deg,#0b1f2f 48%,rgba(11,31,47,.78)),url('${img("hero")}') center/cover">
  <div class="dots"></div>
  <div style="position:relative;width:400px">
    <img src="${img("logo-full-transparent")}" style="height:86px;margin-left:-6px">
    <div style="margin-top:8px;font-size:12px;letter-spacing:.14em;color:var(--gold-l)">อสังหาริมทรัพย์มือสอง × AI ฮวงจุ้ย</div>
    <h1 class="serif" style="margin-top:6px;font-size:27px;line-height:1.22;font-weight:700;white-space:nowrap">ค้นหาบ้านที่ใช่<br>และ<span class="gold">สอดคล้องกับ<br>เส้นทางชีวิตของคุณ</span></h1>
    <p style="margin-top:8px;font-size:13.2px;line-height:1.6;color:#dfe6ea">ซื้อ เช่า ลงทุน อสังหาริมทรัพย์ทุกประเภท พร้อมคะแนนฮวงจุ้ยเฉพาะบุคคล ข้อมูลที่ตรวจสอบได้ และผู้ช่วย AI ที่คุยได้ทั้งพิมพ์และพูด</p>
    <div style="margin-top:10px"><span class="pill em">${I("Sparkles", 17, "#f3de9c")} เริ่มใช้งานฟรี · nspace.live</span></div>
  </div>
  <div style="position:absolute;right:34px;top:36px;width:290px;height:380px">
    <div style="position:absolute;left:0;top:34px">${phone(A.search, 150, { h: 320, rot: -5 })}</div>
    <div style="position:absolute;left:112px;top:0">${phone(A.home, 160, { h: 345, rot: 4 })}</div>
  </div>
</header>

<div style="padding:6px 44px 0;position:relative;margin-top:-6px">
${sec(1, "ใช้งานง่ายเหมือนเล่นแอป")}
<div style="display:flex;align-items:stretch;gap:8px">
  ${[["Search", "a", "ค้นหา พิมพ์หรือพูดก็ได้", "บอกสิ่งที่ต้องการเป็นประโยคธรรมดา เช่น “บ้านเดี่ยวนนทบุรี งบไม่เกิน 5 ล้าน” AI แปลงเป็นตัวกรองให้"], ["Compass", "b", "ดูคะแนนก่อนตัดสินใจ", "Match Score ฮวงจุ้ย · Living Score · ราคาตลาดเบื้องต้น ในหน้าเดียว"], ["CalendarCheck", "c", "นัดชม คุย เสนอราคา", "ทักแชต นัดชม ส่งข้อเสนอราคา และติดตามสถานะในแอป พร้อมแจ้งเตือนทุกขั้น"]].map(([ic, tone, t, d], i) => `${i ? `<div style="display:flex;align-items:center;color:var(--em2)">${I("ChevronRight", 22)}</div>` : ""}<div class="card" style="flex:1;padding:14px 13px;text-align:center"><div class="ic ${tone}" style="margin:0 auto 7px;width:48px;height:48px">${I(ic, 24)}</div><div class="ft" style="font-size:14px">${t}</div><div class="fd" style="margin-top:4px">${d}</div></div>`).join("")}
</div>

<div style="height:16px"></div>
${sec(2, "ตัดสินใจจากข้อมูล ไม่ใช่แค่ความรู้สึก")}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
  ${feat("Compass", "b", "Match Score ฮวงจุ้ยเฉพาะบุคคล", "ใส่ข้อมูลครอบครัวครั้งเดียว (เข้ารหัสในระบบ) ระบบให้คะแนนทุกทรัพย์ พร้อมจุดเด่น จุดควรระวัง และวิธีแก้")}
  ${feat("TrendingUp", "a", "ประเมินราคาตลาดเบื้องต้น", "เทียบทรัพย์ประเภท/เขตเดียวกัน บอกช่วงราคาและว่าราคาประกาศต่ำ/สูงกว่าตลาดเท่าไร (ไม่ใช่การประเมินวิชาชีพ)")}
  ${feat("Waves", "c", "Practical Living Score", "ดูภาระชีวิตจริง: ความเสี่ยงน้ำท่วม เสียงรบกวน ค่าส่วนกลาง ใกล้รถไฟฟ้า โรงเรียน โรงพยาบาล")}
  ${feat("Bot", "d", "ผู้ช่วย AI + อวตารพาชม", "ถามได้ด้วยเสียงหรือพิมพ์ ตอบจากประกาศจริงเท่านั้น และมีห้องไลฟ์/อวตาร AI พาชมทรัพย์")}
</div>

<div style="height:16px"></div>
${sec(3, "ทรัพย์ทุกประเภท ทุกรูปแบบข้อเสนอ")}
<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px">
  ${[["villa", "พูลวิลล่า"], ["condo", "คอนโด"], ["house", "บ้านเดี่ยว"], ["shophouse", "ตึกแถว"], ["land", "ที่ดิน"], ["hotel", "โรงแรม"]].map(([k, t]) => `<div style="position:relative;height:104px;border-radius:14px;overflow:hidden;box-shadow:0 3px 10px rgba(15,42,63,.18)"><img src="${img(k)}" style="width:100%;height:100%;object-fit:cover"><div style="position:absolute;left:0;right:0;bottom:0;padding:16px 8px 6px;background:linear-gradient(transparent,rgba(11,31,47,.88));color:#fff;font-size:11.5px;font-weight:600">${t}</div></div>`).join("")}
</div>
<div style="margin-top:9px;display:flex;flex-wrap:wrap;gap:6px">
  ${[["Tag", "ขาย"], ["KeyRound", "เช่า"], ["CalendarCheck", "เช่าระยะสั้น"], ["Landmark", "เซ้ง/เช่าระยะยาว"], ["HandCoins", "เช่าซื้อ"], ["ArrowRight", "ขายดาวน์"], ["Users", "Co-living"], ["Clock", "เช่ารายชั่วโมง"], ["Building2", "ที่จอดรถ/โกดัง"], ["MapPin", "เช่าที่ดิน"], ["Banknote", "ขายแล้วเช่ากลับ"], ["Gem", "รับข้อเสนอสูงสุด"], ["TrendingUp", "หาผู้ลงทุน"]].map(([ic, t]) => chip(ic, t)).join("")}
</div>
</div>
<div class="pager">1 / 4</div>
</section>`;

/* ───────── หน้า 2 ───────── */
const p2 = `<section class="page">
${slimHead("ไว้ใจได้ ตรวจสอบได้ ทั้งฝั่งผู้ซื้อ เจ้าของ และนายหน้า", "ป้ายยืนยัน · นัดชมและแชต · ลีด · เช่าครบวงจร · ผู้เชี่ยวชาญฮวงจุ้ย")}
<div style="padding:0 44px;position:relative;margin-top:-14px">
${sec(4, "ซื้อ-เช่า อย่างมั่นใจ")}
<div style="display:flex;gap:16px">
  <div style="flex:1">
    ${row("BadgeCheck", "a", "ป้ายยืนยันที่ตรวจจริง", "ตัวตนเจ้าของ โฉนด นายหน้า — ทีมงานตรวจก่อนขึ้นป้าย ที่ยังไม่ตรวจแสดงว่า “รอตรวจ”")}
    ${row("MessageCircle", "c", "แชต นัดชม เสนอราคา", "ทุกขั้นอยู่ในแอป มีรีวิวหลังนัดชมที่เกิดขึ้นจริง")}
    ${row("Calculator", "b", "วางแผนสินเชื่อและเครื่องคำนวณครบ", "ค่างวด แบ่งต้น/ดอก ค่าโอน ผลตอบแทน เช่า vs ซื้อ พร้อมกราฟ")}
    ${row("CalendarCheck", "d", "ฤกษ์โอน/เข้าอยู่", "ปฏิทินวันเหมาะตามข้อมูลฮวงจุ้ย — เลือกวันแล้วจองพิธีขึ้นบ้านใหม่ได้ทันที")}
    ${row("Bell", "a", "แจ้งเตือนครบทุกขั้น", "ราคาลด ทรัพย์ใหม่ตรงใจ นัดชม สลิปอนุมัติ — ในแอปและทาง LINE")}
    ${row("ShieldCheck", "c", "ระวังมิจฉาชีพ", "ระบบตรวจข้อความต้องสงสัย ปุ่มรายงานประกาศ และคำเตือนก่อนโอนเงิน")}
  </div>
  <div style="flex:none;width:176px;padding-top:6px">${phone(A.report, 160, { h: 262, rot: 2 })}</div>
</div>

<div style="height:12px"></div>
${sec(5, "เจ้าของและนายหน้า ลงประกาศง่าย ปิดการขายไว")}
<div style="display:flex;gap:16px">
  <div style="flex:none;width:176px;padding-top:6px">${phone(A.leads, 160, { h: 232, rot: -2 })}</div>
  <div style="flex:1">
    ${row("ListChecks", "a", "ลงประกาศทีละขั้น", "ผู้ช่วยกรอกข้อมูล อัปโหลดรูป (ย่อและใส่ลายน้ำให้) บันทึกอัตโนมัติ")}
    ${row("Languages", "b", "AI เขียนและแปล ไทย · อังกฤษ · จีน", "เจ้าของตรวจแก้ก่อนบันทึกเสมอ — AI ไม่เผยแพร่เอง")}
    ${row("ClipboardCheck", "c", "ลีดเป็นระบบ", "บอร์ดลูกค้าสนใจ นัดชม ข้อเสนอราคา และบันทึกติดตาม")}
    ${row("Rocket", "d", "Boost และแพ็กเกจนายหน้า", "ดันประกาศขึ้นก่อน, Off-market, สิทธิ์ลงประกาศตามแพ็กเกจ")}
    ${row("Users", "a", "Reverse Matching", "บอกผู้ซื้อที่กำลังหาทรัพย์แบบนี้ ให้เสนอทรัพย์ได้ตรงกลุ่ม")}
    ${row("ChartColumn", "b", "สถิติและรายได้", "ยอดชม รายการโปรด ลีดต่อประกาศ และสรุปรายได้ค่าเช่า")}
  </div>
</div>

<div style="height:10px"></div>
${sec(6, "บริหารการเช่าครบวงจร")}
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:9px">
  ${[["FileSignature", "a", "สัญญาเช่า e-sign", "ลงนามด้วยชื่อ เก็บลายนิ้วมือดิจิทัลของเนื้อหา"], ["Receipt", "b", "ใบแจ้งหนี้รายเดือน", "ออกให้อัตโนมัติ แจ้งเตือนก่อนครบกำหนด"], ["Wrench", "c", "แจ้งซ่อม", "ผู้เช่าแจ้ง เรียกช่างด่วนได้ปุ่มเดียว ปิดงานแล้วบันทึกค่าซ่อม"], ["Wallet", "d", "ชำระ PromptPay", "แนบสลิป ทีมงานตรวจ — NSpace ไม่ถือเงินแทน"]].map(([ic, tone, t, d]) => `<div class="card" style="padding:12px"><div class="ic ${tone}" style="width:38px;height:38px;margin-bottom:6px">${I(ic, 19)}</div><div class="ft" style="font-size:13px">${t}</div><div class="fd" style="font-size:10.8px">${d}</div></div>`).join("")}
</div>

<div style="height:12px"></div>
${sec(7, "ซินแสและไลฟ์พาชม")}
<div style="display:flex;flex-wrap:wrap;gap:7px">
  ${[["Gem", "จองนัดปรึกษาซินแสออนไลน์/ที่ทรัพย์"], ["Video", "ห้องไลฟ์พาชมทรัพย์"], ["Bot", "อวตาร AI ผู้ช่วยพาชม"], ["Star", "รีวิวผู้เชี่ยวชาญหลังนัดจริง"], ["Compass", "รายงานฮวงจุ้ย/แพ็กเกจครอบครัว"]].map(([ic, t]) => chip(ic, t)).join("")}
</div>
</div>
<div class="pager">2 / 4</div>
</section>`;

/* ───────── หน้า 3 (บริการ) ───────── */
const p3 = `<section class="page">
${slimHead("บริการสำหรับทรัพย์ ครบจบในที่เดียว", "ตรวจ · ปรับปรุง · ดูแลต่อเนื่อง · ติดตามงานและตรวจรับในระบบ")}
<div style="padding:0 44px;position:relative;margin-top:-14px">
${sec(8, "NSpace Services — 49 บริการ ในเครื่องยนต์เดียว")}
<div style="display:flex;gap:16px">
  <div style="flex:1">
    <p style="font-size:12.2px;line-height:1.6;color:#41505b;margin:0 0 8px">เลือกบริการ จ่ายเงิน และติดตามงานได้ในที่เดียว — จากหน้าทรัพย์กดขอบริการที่เหมาะกับคุณได้เลย ระบบเติมข้อมูลทรัพย์ให้</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px">
      ${[["Search", "a", "ตรวจ-ตัดสินใจก่อนซื้อ/เช่า", "8 บริการ"], ["Scale", "b", "ซื้อ-ขาย-โอน", "7 บริการ"], ["Hammer", "c", "ปรับปรุง-ก่อสร้าง", "14 บริการ"], ["Truck", "d", "ย้ายเข้าอยู่", "6 บริการ"], ["Sparkles", "a", "ดูแลต่อเนื่อง", "8 บริการ"], ["Camera", "b", "สำหรับเจ้าของ/นายหน้า", "6 บริการ"]].map(([ic, tone, t, d]) => `<div class="card" style="display:flex;gap:9px;padding:9px 10px;align-items:center"><div class="ic ${tone}" style="width:32px;height:32px">${I(ic, 17)}</div><div><div class="ft" style="font-size:11.6px">${t}</div><div class="fd" style="font-size:10.6px">${d}</div></div></div>`).join("")}
    </div>
  </div>
  <div style="flex:none;width:176px;padding-top:2px">${phone(A.services, 160, { h: 215, rot: 2 })}</div>
</div>
<div style="height:10px"></div>
<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:7px">
  ${[["FileText", "a", "รายงาน", "จ่ายล่วงหน้า → ลงพื้นที่ → รายงาน/ไฟล์"], ["HardHat", "c", "โปรเจกต์", "ประเมิน → สัญญา → งวดเงิน → รายวัน → ตรวจรับ"], ["Repeat", "b", "ต่อเนื่อง", "แพ็กเกจรายเดือน → รายงานทุกครั้ง"], ["CalendarCheck", "d", "ครั้งเดียว", "จ่ายก่อน → ทำตามนัด → กดยืนยันรับ"], ["Handshake", "a", "ส่งต่อ", "สินเชื่อ/ประกัน ส่งต่อพันธมิตรเมื่อคุณยินยอม"]].map(([ic, tone, t, d]) => `<div class="card" style="padding:9px 9px"><div class="ic ${tone}" style="width:30px;height:30px">${I(ic, 16)}</div><div class="ft" style="font-size:11.6px;margin-top:5px">${t}</div><div class="fd" style="font-size:10px;line-height:1.45">${d}</div></div>`).join("")}
</div>

<div style="height:8px"></div>
${sec(9, "เห็นความคืบหน้า ตรวจรับได้ ไว้ใจได้")}
<div style="display:flex;gap:16px">
  <div style="flex:none;width:176px;padding-top:6px">${phone(A.svcreport, 160, { h: 236, rot: -2 })}</div>
  <div style="flex:1">
    ${row("ChartPie", "a", "รายงานตรวจแบบแดชบอร์ด", "คะแนนสภาพ สัดส่วนข้อพบ ค่าซ่อมโดยประมาณ และรูปหลักฐาน — เห็นหลังผู้ตรวจส่งมอบเท่านั้น")}
    ${row("Camera", "b", "ติดตามงานรายวันพร้อมรูป", "กราฟแผน vs จริง เตือนผู้ให้บริการทุก 17:00 ถามคำถามใต้รูปได้")}
    ${row("ClipboardCheck", "c", "ตรวจรับเป็นข้อ ผ่าน/ไม่ผ่าน", "ลงนามรับมอบ เงินประกันผลงาน และช่วงรับประกัน — ตรวจซ้ำตรวจรับบ้านใหม่ได้")}
    ${row("Wallet", "d", "จ่ายผ่านพร้อมเพย์ ทีมตรวจสลิป", "ล็อกสัญญาด้วย SHA-256 ซ่อนเบอร์ติดต่อก่อนเซ็นสัญญา มีผู้ประสานงานไกล่เกลี่ย")}
    ${row("BadgeCheck", "a", "ผู้ให้บริการผ่านการตรวจเอกสาร", "บัตร/ทะเบียน/ใบอนุญาต/ประกัน — ที่ยังไม่ตรวจแสดงว่า “รอตรวจ”")}
  </div>
</div>

<div style="height:8px"></div>
${sec(10, "วางแผนสินเชื่อ และต่อยอดบริการ")}
<div style="display:flex;gap:16px">
  <div style="flex:1">
    ${row("Landmark", "b", "เครื่องมือวางแผนสินเชื่อ", "ค่างวด แบ่งต้น/ดอก เงินดาวน์ และกราฟการผ่อน ฝังบนหน้าทรัพย์ขายและหน้าเครื่องคำนวณ")}
    ${row("Handshake", "a", "ส่งต่อสินเชื่อ/ประกัน เมื่อคุณยินยอม", "เลือกพันธมิตรเอง ข้อมูลเข้ารหัส ถอนความยินยอมแล้วข้อมูลถูกลบ")}
    ${row("Paperclip", "c", "ส่งมอบเป็นไฟล์ได้", "ภาพ/โดรน/360° ผลรังวัด รายงานประเมิน คำแปล — ไฟล์เป็นส่วนตัว เห็นหลังส่งมอบ")}
    ${row("Home", "d", "เชื่อมกับทุกส่วน", "ฤกษ์ขึ้นบ้านใหม่ · เรียกช่างจากแจ้งซ่อม · บริหารห้องเช่าเห็นค่าเช่า/ใบแจ้งหนี้")}
  </div>
  <div style="flex:none;width:176px">${phone(A.mortgage, 160, { h: 190, rot: 2 })}</div>
</div>
<p class="note" style="margin-top:8px">ราคาและรายชื่อผู้ให้บริการ/พันธมิตรในภาพ เป็นข้อมูลตัวอย่างระหว่างทดลองระบบ</p>
</div>
<div class="pager">3 / 4</div>
</section>`;

/* ───────── หน้า 4 ───────── */
const p4 = `<section class="page">
${slimHead("เบื้องหลังที่ดูแลคุณ: ปลอดภัย โปร่งใส ตรวจสอบได้", "ควบคุมได้ทั้งระบบ · ตรวจสอบย้อนหลังได้ · ข้อมูลเป็นของคุณ")}
<div style="padding:0 44px;position:relative;margin-top:-14px">
${sec(11, "ผู้ดูแลระบบควบคุมได้ทั้งระบบ")}
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:9px">
  ${[["ToggleRight", "a", "เปิด-ปิดฟีเจอร์ทีละอย่าง", "แยกสิทธิ์ลงประกาศเจ้าของ/นายหน้า และเจ้าของเลือกเปิด-ปิดส่วนฮวงจุ้ย เข็มทิศ AI อวตาร ต่อประกาศ"], ["ScrollText", "b", "Audit trail", "เปิด/ปิดการเก็บ และติ๊กเลือกชนิด event ที่ต้องการ"], ["ClipboardCheck", "c", "คิวตรวจ", "ประกาศ ใบอนุญาตเช่าระยะสั้น เอกสารยืนยัน รายงานประกาศ"], ["ChartColumn", "d", "สถิติการใช้งาน", "DAU/WAU/MAU การคงอยู่ของผู้ใช้ และ event หลัก"], ["Users", "a", "จัดการผู้ใช้", "ระงับ/คืนสิทธิ์ ให้สิทธิ์เจ้าหน้าที่ พร้อมบันทึก"], ["Palette", "b", "แบรนด์ของคุณเอง", "ชื่อ โลโก้ ไอคอนแท็บ ตั้งได้เอง ราคา แพ็กเกจ และอัตราคำนวณปรับได้"]].map(([ic, tone, t, d]) => `<div class="card" style="padding:12px"><div class="ic ${tone}" style="width:38px;height:38px;margin-bottom:6px">${I(ic, 19)}</div><div class="ft" style="font-size:13px">${t}</div><div class="fd" style="font-size:10.8px">${d}</div></div>`).join("")}
</div>

<div style="height:14px"></div>
${sec(12, "ทำไมไว้ใจ NSpace ได้")}
<div style="border-radius:18px;background:linear-gradient(135deg,#0b1f2f,#0f4a45);color:#faf7f0;padding:16px 18px;display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;box-shadow:0 8px 22px rgba(11,31,47,.3);border:1px solid rgba(212,175,97,.5)">
  ${[["Scale", "ฮวงจุ้ยเป็นข้อมูลประกอบ", "ให้ข้อมูลตามหลักความเชื่อเพื่อช่วยคิด ไม่ใช่การรับประกันผลหรือคำวินิจฉัย"], ["Bot", "AI ไม่ตัดสินใจแทนคุณ", "ตอบจากข้อมูลประกาศจริง ผลงานของ AI เจ้าของตรวจแก้ได้ และราคาเบื้องต้นไม่ใช่การประเมินวิชาชีพ"], ["Lock", "ข้อมูลเป็นของคุณ (PDPA)", "วันเกิดและข้อมูลครอบครัวเข้ารหัสฝั่งเซิร์ฟเวอร์ ส่งออกหรือลบได้เอง ไม่ส่งข้อมูลส่วนตัวให้ AI"], ["ShieldCheck", "ปลอดภัยตั้งแต่ฐานข้อมูล", "ทุกตารางมี RLS · ตรวจความปลอดภัยอัตโนมัติ · เช่าระยะสั้นต่ำกว่า 30 วันเฉพาะทรัพย์ที่มีใบอนุญาตโรงแรมที่ตรวจแล้ว"]].map(([ic, t, d]) => `<div style="display:flex;gap:10px"><div style="flex:none;width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;color:var(--gold-l)">${I(ic, 18)}</div><div><div style="font-weight:700;font-size:13.5px;color:var(--gold-l)">${t}</div><div style="font-size:11px;line-height:1.5;color:#dfe6ea;margin-top:2px">${d}</div></div></div>`).join("")}
</div>

<div style="height:14px"></div>
${sec(13, "พร้อมต่อยอดและใช้ได้ทุกที่")}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
  <div class="card" style="padding:14px"><div style="display:flex;gap:10px;align-items:center"><div class="ic c">${I("Code", 21)}</div><div class="ft">API และ Widget สำหรับพาร์ตเนอร์</div></div><div class="fd" style="margin-top:7px">นำเครื่องวิเคราะห์ฮวงจุ้ยไปใช้ในเว็บของคุณ: API key รายคีย์ โควตารายเดือน ใบแจ้งหนี้อัตโนมัติ และ widget ที่ใส่ชื่อ/สีของแบรนด์คุณเองได้</div></div>
  <div class="card" style="padding:14px"><div style="display:flex;gap:10px;align-items:center"><div class="ic a">${I("Globe", 21)}</div><div class="ft">3 ภาษา โหมดมืด ติดตั้งเป็นแอป</div></div><div class="fd" style="margin-top:7px">ไทย · English · 中文 พร้อมโหมดมืด ติดตั้งเป็นแอป (PWA) ได้จากเบราว์เซอร์ ใช้งานเต็มหน้าจอบนมือถือ</div><div style="margin-top:8px;display:flex;gap:6px">${chip("Languages", "TH")}${chip("Languages", "EN")}${chip("Languages", "中文")}${chip("Moon", "Dark")}${chip("Smartphone", "PWA")}</div></div>
</div>

<div style="margin-top:16px;border-radius:18px;background:linear-gradient(120deg,#0f5c4a,#0b1f2f);color:#faf7f0;padding:14px 20px;display:flex;align-items:center;gap:18px;border:1px solid rgba(212,175,97,.6)">
  <img src="${img("logo-mark-transparent")}" style="height:62px">
  <div style="flex:1"><div class="serif" style="font-size:22px;font-weight:700">เริ่มค้นหาบ้านที่ใช่ วันนี้</div><div style="font-size:12.5px;color:#dfe6ea;margin-top:3px">สมัครฟรีด้วย Google หรือ LINE · nspace.live</div><div style="margin-top:9px"><span class="pill em" style="padding:7px 16px;font-size:13px">เริ่มใช้งานฟรี</span></div></div>
  <div style="background:#fff;border-radius:12px;padding:7px;width:84px;height:84px">${A.qr.replace("<svg", '<svg style="width:100%;height:100%"')}</div>
</div>
<p class="note" style="margin-top:10px">NSpace ไม่ใช่นายหน้า ผู้ประเมินราคา หรือผู้ให้คำปรึกษากฎหมาย คะแนนฮวงจุ้ย ราคาประเมินเบื้องต้น ค่าคำนวณภาษี/ค่าธรรมเนียม และแม่แบบสัญญา เป็นข้อมูลประกอบการตัดสินใจเท่านั้น ควรตรวจสอบเอกสารสิทธิ์และปรึกษาผู้เชี่ยวชาญก่อนทำธุรกรรมเสมอ ภาพหน้าจอในเอกสารนี้มาจากข้อมูลตัวอย่าง</p>
</div>
<div class="pager">4 / 4</div>
</section>`;

const files = await render(pageHtml(p1 + p2 + p3 + p4, "NSpace — Infographic"), outDir, "NSpace-Infographic");
console.log(files.join("\n"));
