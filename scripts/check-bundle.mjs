// ตรวจว่า secret/service role ไม่หลุดไปฝั่ง browser (.next/static)
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = ".next/static";
const bad = [/service_role/i, /SUPABASE_SECRET/i, /sb_secret_[A-Za-z0-9_-]{16,}/];
const secret = process.env.SUPABASE_SECRET_KEY;
let hits = 0;
function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const s = readFileSync(p, "utf8");
      for (const re of bad) if (re.test(s)) { console.error(`LEAK ${re} in ${p}`); hits++; }
      if (secret && s.includes(secret)) { console.error(`LEAK secret value in ${p}`); hits++; }
    }
  }
}
walk(root);
if (hits) process.exit(1);
console.log("bundle clean: no server secrets in .next/static");
