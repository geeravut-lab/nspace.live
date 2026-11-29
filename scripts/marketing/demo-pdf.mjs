// PDF "ข้อมูลเดโมสำหรับนำเสนอผู้ลงทุน" จาก docs/DEMO-DATA.md ในรูปแบบเดียวกับ Infographic
// ใช้: node scripts/marketing/demo-pdf.mjs <โฟลเดอร์ภาพหน้าจอ> <โฟลเดอร์ผลลัพธ์>   (ไม่พิมพ์รหัสผ่านเดโมลงเอกสาร)
import { ROOT, icon as I, prepAssets, phone, pageHtml, render } from "./lib.mjs";
import { join } from "node:path";

const [shots, outDir] = [process.argv[2], process.argv[3]];
const A = await prepAssets(join(outDir, "work-demo"), { shots, assets: `${ROOT}/scripts/demo/assets` });
const img = (k) => `file://${A[k]}`;
const sec = (n, t) => `<div class="sec"><div class="n">${n}</div><h2>${t}</h2><div class="rule"></div></div>`;
const chip = (ic, t) => `<span class="chip"><span class="i">${I(ic, 14)}</span>${t}</span>`;
const code = (t) => `<code style="font-family:'DejaVu Sans Mono',monospace;font-size:10.4px;background:#f3efe5;border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--navy);word-break:break-all">${t}</code>`;
const kpi = (n, t, ic) => `<div style="flex:1;border-radius:14px;background:rgba(255,255,255,.1);border:1px solid rgba(212,175,97,.45);padding:11px 12px;text-align:center"><div style="color:var(--gold-l);display:flex;justify-content:center">${I(ic, 18)}</div><div style="font-size:25px;font-weight:700;color:#fff;line-height:1.15">${n}</div><div style="font-size:10.8px;color:#c9d3db">${t}</div></div>`;
const role = (ic, tone, name, accs, note = "") => `<div class="card" style="padding:12px"><div style="display:flex;gap:9px;align-items:center"><div class="ic ${tone}" style="width:36px;height:36px">${I(ic, 18)}</div><div class="ft" style="font-size:13px">${name}</div></div><div style="margin-top:7px;display:flex;flex-direction:column;gap:3px">${accs.map((a) => code(a)).join("")}</div>${note ? `<div class="fd" style="margin-top:6px;font-size:10.6px">${note}</div>` : ""}</div>`;
const step = (n, title, cmd, desc) => `<div class="card" style="padding:11px 12px"><div style="display:flex;gap:9px;align-items:center"><div style="flex:none;width:26px;height:26px;border-radius:50%;background:var(--gold-soft);border:1.5px solid var(--gold);color:var(--gold-ink);font-weight:700;display:flex;align-items:center;justify-content:center;font-size:12.5px">${n}</div><div class="ft" style="font-size:12.6px">${title}</div></div><div style="margin:6px 0 4px">${code(cmd)}</div><div class="fd" style="font-size:10.6px">${desc}</div></div>`;

const p1 = `<section class="page">
<header class="hero" style="height:300px;padding:26px 44px 0;background:linear-gradient(100deg,#0b1f2f 55%,rgba(11,31,47,.8)),url('${img("hero")}') center/cover"><div class="dots"></div>
  <img src="${img("logo-mark-transparent")}" style="position:absolute;right:40px;top:24px;height:84px">
  <div style="position:relative;max-width:620px"><div style="font-size:12px;letter-spacing:.14em;color:var(--gold-l)">สำหรับนำเสนอผู้ลงทุน · NSpace.live</div>
  <h1 class="serif" style="margin-top:6px;font-size:32px;line-height:1.3;font-weight:700">ข้อมูลเดโม <span class="gold">ผู้ใช้ทุกบทบาท</span><br>จำลองการใช้งานจริงทั้งระบบ</h1>
  <p style="margin-top:8px;font-size:12.6px;color:#dfe6ea;line-height:1.6">ทุกรายการในระบบเดโมติดป้ายชัดเจนและลบได้ทั้งหมดก่อนเปิดตัวจริง</p></div>
  <div style="position:relative;display:flex;gap:10px;margin-top:14px">${kpi("16", "บัญชีเดโมทุกบทบาท", "Users")}${kpi("25", "ประกาศตัวอย่าง", "Building2")}${kpi("13", "รูปแบบข้อเสนอ", "Tag")}${kpi("12", "ประเภททรัพย์", "House")}${kpi("45", "ขั้นตอนจำลองใช้งาน", "ListChecks")}</div>
</header>
<div style="padding:6px 44px 0;margin-top:-6px;position:relative">
${sec(1, "บัญชีเดโม — อีเมลรูปแบบ demo.&lt;บทบาท&gt;@demo.nspace.live")}
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:9px">
  ${role("ShieldCheck", "a", "ผู้ดูแลระบบ", ["demo.admin"], "เข้าหน้าแอดมินได้ทั้งหมด")}
  ${role("UserCheck", "c", "เจ้าหน้าที่", ["demo.staff"], "ตรวจประกาศ เอกสาร สลิป")}
  ${role("Home", "b", "เจ้าของทรัพย์", ["demo.owner1", "demo.owner2", "demo.owner3"])}
  ${role("Briefcase", "d", "นายหน้า", ["demo.agent1", "demo.agent2"], "agent1 ซื้อแพ็กเกจ Pro")}
  ${role("Search", "a", "ผู้ซื้อ", ["demo.buyer1", "demo.buyer2", "demo.buyer3", "demo.buyer4"])}
  ${role("KeyRound", "c", "ผู้เช่า", ["demo.tenant1", "demo.tenant2"])}
  ${role("TrendingUp", "b", "ผู้ลงทุน", ["demo.investor1"])}
  ${role("Compass", "d", "ซินแส", ["demo.expert1", "demo.expert2"])}
</div>
<div class="card" style="margin-top:10px;padding:11px 14px;display:flex;gap:11px;align-items:center;background:var(--gold-soft);border-color:#ead9a4"><div class="ic b" style="background:#fff">${I("Lock", 19)}</div><div class="fd" style="font-size:11.6px;color:var(--ink)"><b>รหัสผ่านตั้งผ่านตัวแปร</b> ${code("DEMO_PASSWORD")} <b>ไม่เก็บใน repo</b> — ขอรหัสสำหรับการนำเสนอจากผู้ดูแลระบบ</div></div>

<div style="height:10px"></div>
${sec(2, "ลำดับการสร้าง (รันซ้ำได้)")}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">${step(1, "ผู้ใช้ + ประกาศ 25 รายการ", "node scripts/demo/seed.mjs", "13 รูปแบบข้อเสนอ · 12 ประเภททรัพย์ · รูป · รายการโปรด · บัญชี PromptPay ตัวอย่าง")}
${step(2, "จำลองใช้งานจริงผ่านหน้าจอ (T01–T43)", "E2E_BASE_URL=https://nspace.live npx playwright test -c playwright.demo.config.ts demo", "ผู้ใช้แต่ละบทบาทกดใช้งานจริงบนเว็บ เกิดธุรกรรมและข้อมูลต่อเนื่อง")}
${step(3, "ปิดนัดชมและรีวิว (T12/T13/T44/T45)", "… followup", "ปิดนัดชม รีวิว ซินแสจบนัด/รีวิว")}
${step(4, "เติมประวัติให้ครบทุกชนิด", "node scripts/demo/seed-extra.mjs", "แชต นัดชม รีวิว ข้อเสนอราคา รายงาน ยืนยันตัวตน ไลฟ์ ซินแส การชำระเงิน สัญญา ใบแจ้งหนี้ แจ้งซ่อม")}</div>
</div><div class="pager">1 / 2</div></section>`;

const p2 = `<section class="page">
<header class="hero" style="height:136px;padding:30px 44px 0"><div class="dots"></div><img src="${img("logo-mark-transparent")}" style="position:absolute;right:40px;top:22px;height:84px"><div class="serif" style="position:relative;font-size:25px;font-weight:700;line-height:1.25">สิ่งที่ผู้ลงทุนจะเห็น และสิ่งที่ต้องรู้</div><div style="position:relative;margin-top:6px;font-size:12.5px;color:#c9d3db">ภาพจากระบบจริงด้วยข้อมูลตัวอย่าง · วิธีลบก่อนเปิดตัว · ข้อจำกัด</div></header>
<div style="padding:0 44px;position:relative;margin-top:-14px">
${sec(3, "ภาพจากระบบเดโม")}
<div style="display:flex;gap:14px;align-items:flex-start">
  <div style="flex:none;width:158px">${phone(A.search, 150, { h: 270, rot: -2 })}</div>
  <div style="flex:none;width:158px;margin-top:18px">${phone(A.viewings, 150, { h: 270, rot: 1 })}</div>
  <div style="flex:none;width:158px;margin-top:6px">${phone(A.income, 150, { h: 270, rot: -1 })}</div>
  <div style="flex:1;display:flex;flex-direction:column;gap:7px;padding-top:6px">
    <div class="ft" style="font-size:13px">ประวัติข้อมูลที่เติมให้ครบทุกชนิด</div>
    <div style="display:flex;flex-wrap:wrap;gap:5px">${["แชต", "นัดชม", "รีวิว", "ข้อเสนอราคา", "รายงานฮวงจุ้ย", "ยืนยันตัวตน", "ไลฟ์", "ซินแส", "การชำระเงิน", "สัญญาเช่า", "ใบแจ้งหนี้", "แจ้งซ่อม"].map((t) => `<span class="chip" style="padding:4px 9px;font-size:10.6px">${t}</span>`).join("")}</div>
  </div>
</div>
<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px;margin-top:12px">${[["villa", "พูลวิลล่า"], ["condo", "คอนโด"], ["shophouse", "ตึกแถว"], ["land", "ที่ดิน"], ["office", "สำนักงาน"], ["warehouse", "โกดัง"]].map(([k, t]) => `<div style="position:relative;height:78px;border-radius:12px;overflow:hidden"><img src="${img(k)}" style="width:100%;height:100%;object-fit:cover"><div style="position:absolute;left:0;right:0;bottom:0;padding:12px 7px 4px;background:linear-gradient(transparent,rgba(11,31,47,.88));color:#fff;font-size:10.6px;font-weight:600">${t}</div></div>`).join("")}</div>

<div style="height:16px"></div>
${sec(4, "ทุกอย่างติดป้าย ลบได้หมด")}
<div style="display:flex;flex-wrap:wrap;gap:7px">${[["Mail", "อีเมลลงท้าย @demo.nspace.live"], ["Link", "ประกาศมี slug ขึ้นต้น demo-"], ["FileText", "สลิป/เอกสารยืนยันเป็นไฟล์ตัวอย่าง"], ["Wallet", "บัญชี PromptPay เป็นเลขตัวอย่าง"], ["Image", "รูปทรัพย์เสมือนจริงสร้างด้วย AI"]].map(([ic, t]) => chip(ic, t)).join("")}</div>

<div style="height:16px"></div>
${sec(5, "ลบก่อนเปิดตัวจริง")}
<div style="border-radius:16px;background:var(--rose-soft);border:1px solid #e3bfb4;padding:14px 16px;display:flex;gap:12px"><div class="ic d" style="background:#fff;flex:none">${I("Trash2", 20)}</div><div><div class="ft" style="color:#7d2a1c">ลบข้อมูลเดโมทั้งหมดด้วยคำสั่งเดียว</div><div style="margin:6px 0">${code("DEMO_PASSWORD=x node scripts/demo/purge.mjs --yes")}</div><div class="fd" style="color:#5a3028">ลบผู้ใช้เดโม ประกาศ ไฟล์ สัญญา และนัดซินแส พร้อมคืนค่าราคาและบัญชีรับเงิน — audit_log เป็น append-only จึงคงอยู่</div></div></div>

<div style="height:16px"></div>
${sec(6, "ข้อจำกัดที่ควรบอกผู้ลงทุน")}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
  <div class="card" style="padding:13px;display:flex;gap:10px"><div class="ic c" style="flex:none">${I("Image", 20)}</div><div><div class="ft" style="font-size:13px">รูปทรัพย์เป็นภาพประกอบ</div><div class="fd">ภาพเสมือนจริงสร้างด้วย AI ครบทุกประเภททรัพย์ ตัด/ปรับโทนเป็นหลายมุม — ไม่ใช่ทรัพย์จริง</div></div></div>
  <div class="card" style="padding:13px;display:flex;gap:10px"><div class="ic b" style="flex:none">${I("FileText", 20)}</div><div><div class="ft" style="font-size:13px">เอกสารและบัญชีรับเงินเป็นตัวอย่าง</div><div class="fd">สลิป/เอกสารยืนยันเป็นไฟล์ตัวอย่าง บัญชี PromptPay เป็นเลขตัวอย่าง ไม่ใช่เลขจริง</div></div></div>
</div>
<p class="note" style="margin-top:14px">เอกสารนี้สรุปจาก docs/DEMO-DATA.md · ข้อมูลทั้งหมดในระบบเดโมเป็นข้อมูลสมมติเพื่อการนำเสนอเท่านั้น</p>
</div><div class="pager">2 / 2</div></section>`;

const files = await render(pageHtml(p1 + p2, "NSpace — ข้อมูลเดโม"), outDir, "NSpace-DEMO-DATA");
console.log(files.join("\n"));
