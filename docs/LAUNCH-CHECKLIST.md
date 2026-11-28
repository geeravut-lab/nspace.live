# เช็กลิสต์ก่อนเปิดตัวจริง (go-live)

รันตรวจอัตโนมัติ: `source env.sh; node scripts/launch/preflight.mjs https://nspace.live` (✘ = ต้องแก้ก่อนเปิด)

## ต้องทำ (เจ้าของ/ทีม)
- [ ] ลบข้อมูลเดโมทั้งหมด: `node scripts/demo/purge.mjs --yes` (บัญชี @demo.nspace.live, ประกาศ, ธุรกรรม) และ **เปลี่ยนรหัสผ่านบัญชีแอดมินเดโม** หากยังเหลือ
- [ ] ตั้งบัญชี PromptPay จริงที่ `/admin/pricing` + ราคา/ส่วนแบ่งที่ตัดสินใจแล้ว
- [ ] ตั้ง `OWNER_EMAILS` ที่ Vercel (เจ้าของแพลตฟอร์ม)
- [ ] ทนายตรวจ: นโยบายความเป็นส่วนตัว/ข้อกำหนด, แม่แบบสัญญาเช่า, ตัวเลขภาษี/ค่าธรรมเนียมโอน/ขายฝาก
- [ ] DPA กับ Supabase, Vercel, LINE, ผู้ให้บริการ AI; แต่งตั้ง DPO/ผู้ติดต่อ (ดู `docs/PDPA-OPERATIONS.md`)
- [ ] แผนสำรองข้อมูล: อัปเกรด Supabase หรือตั้งงานสำรองจากสคริปต์ + ซ้อมกู้คืนหนึ่งครั้ง (ดู `docs/BACKUP-RESTORE.md`)
- [ ] ตั้ง uptime monitor ภายนอกที่ `https://nspace.live/api/health`

## ควรทำ (ไม่บังคับ)
- [ ] ผูก LINE OA จริง (channel secret/token/basic ID + webhook) แล้วทดสอบส่งจริง
- [ ] ใส่ AI key (Anthropic/Gemini) ที่ `/admin/ai`; ตั้ง Geoapify ที่ `/admin/places`
- [ ] ยืนยัน TAKRA กับเอกสาร API จริง
- [ ] ตั้ง SMTP ของ Supabase Auth ให้ส่งอีเมลจากโดเมน nspace.live
- [ ] ทดสอบมือถือจริง (iOS Safari / Android Chrome) โดยเฉพาะการพูดแทนพิมพ์ และอวตาร
