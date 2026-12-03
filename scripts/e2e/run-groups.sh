#!/bin/bash
# รัน e2e ทีละกลุ่มไฟล์ พร้อมรอฐานข้อมูลสุขภาพดีก่อนทุกกลุ่ม + พัก 20 วินาทีระหว่างกลุ่ม (ลดโหลดบน Supabase production)
# ใช้: bash scripts/e2e/run-groups.sh <logfile> "<spec spec>" "<spec>" ...      (หนึ่งอาร์กิวเมนต์ = หนึ่งกลุ่ม)
# ต้อง export env ของ Supabase/PII และ E2E_BASE_URL ไว้ก่อน (ดู CLAUDE.md / docs/NSPACE-PLAN.md ข้อ 40)
# คำแนะนำ: build ของชุดทดสอบด้วย NEXT_PUBLIC_LIVE_REALTIME=0 (ปิด socket ลดโหลด realtime.authorize)
#          ยกเว้นสเปกที่ทดสอบ live sync (phase5) ให้รันบน build ปกติแยกต่างหาก
cd "$(dirname "$0")/../.." || exit 1
LOG=${1:?logfile}; shift
for g in "$@"; do
  bash scripts/e2e/health-guard.sh >> "$LOG" 2>&1 || { echo "STOP: DB unhealthy before group: $g" >> "$LOG"; exit 2; }
  echo "=== GROUP: $g" >> "$LOG"
  # shellcheck disable=SC2086
  npx playwright test $g --trace off >> "$LOG" 2>&1
  echo "=== END: $g (exit $?)" >> "$LOG"
  sleep 20
done
echo "=== ALL DONE" >> "$LOG"
