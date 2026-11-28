// เติมรูปให้ประกาศเดโมที่ยังไม่มีรูป (รันซ้ำได้):  source env.sh; node scripts/demo/images.mjs
import { createClient } from "@supabase/supabase-js";
import { LISTINGS } from "./data.mjs";
import { render, VARIANTS } from "./imgs.mjs";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let added = 0;
for (const L of LISTINGS) {
  if (!L.img) continue;
  const { data: l } = await sb.from("listings").select("id").eq("slug", `demo-${L.k}`).maybeSingle();
  if (!l) continue;
  const { count } = await sb.from("listing_media").select("id", { count: "exact", head: true }).eq("listing_id", l.id).eq("kind", "image");
  if ((count ?? 0) > 0) continue;
  const vs = VARIANTS[L.img].slice(0, L.imgs ?? 4);
  for (let i = 0; i < vs.length; i++) {
    const p = `${l.id}/${i}.webp`, tp = `${l.id}/${i}-t.webp`;
    const [full, th] = await Promise.all([render(vs[i], false), render(vs[i], true)]);
    for (const [path, b] of [[p, full], [tp, th]]) { const u = await sb.storage.from("listing-media").upload(path, b, { contentType: "image/webp", upsert: true }); if (u.error) throw u.error; }
    const r = await sb.from("listing_media").insert({ listing_id: l.id, kind: "image", storage_path: p, thumb_path: tp, sort_order: i, is_cover: i === 0 }).select("id");
    if (r.error) throw r.error;
    added++;
  }
}
console.log("รูปที่เพิ่ม:", added);
