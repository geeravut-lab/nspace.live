#!/bin/bash
# รอจน Supabase (db/rest/auth) เป็น ACTIVE_HEALTHY ติดกัน 2 ครั้ง ก่อนยิงชุดทดสอบ — กันซ้ำรอยวันที่ e2e ทำให้ฐานข้อมูลเครื่อง Nano ล่ม
# ต้องมี NEXT_PUBLIC_SUPABASE_URL (ดึง project ref) และ SUPABASE_ACCESS_TOKEN (Management API) — ห้ามเขียน token ลงไฟล์/commit
# ใช้: bash scripts/e2e/health-guard.sh   (exit 0 = สุขภาพดี, 1 = ยังไม่ดีหลังรอ ~15 นาที)
set -u
REF=$(echo "${NEXT_PUBLIC_SUPABASE_URL:-}" | sed -E 's#https://([a-z0-9]+)\.supabase\.co.*#\1#')
[ -n "$REF" ] || { echo "guard: NEXT_PUBLIC_SUPABASE_URL missing" >&2; exit 1; }
AUTH=(); [ -n "${SUPABASE_ACCESS_TOKEN:-}" ] && AUTH=(-H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN")
ok=0
for _ in $(seq 1 60); do
  r=$(curl -s -m 30 "${AUTH[@]}" "https://api.supabase.com/v1/projects/$REF/health?services=db&services=rest&services=auth" \
      | python3 -c "import sys,json; print(all(x['status']=='ACTIVE_HEALTHY' for x in json.load(sys.stdin)))" 2>/dev/null)
  if [ "$r" = "True" ]; then ok=$((ok+1)); [ "$ok" -ge 2 ] && { echo "guard: healthy"; exit 0; }; else ok=0; fi
  sleep 15
done
echo "guard: UNHEALTHY after wait"; exit 1
