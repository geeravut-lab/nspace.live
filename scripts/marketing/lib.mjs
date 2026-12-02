// ตัวช่วยสร้าง Infographic ธีม NSpace (กรมท่า + ทอง + เขียวมรกต) — HTML → PDF/PNG ด้วย Chromium
import { createRequire } from "node:module";
import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import QRCode from "qrcode";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const L = require("lucide-react");
export const ROOT = resolve(new URL("../..", import.meta.url).pathname);
const FS = `${ROOT}/node_modules/@fontsource`;

export const icon = (name, size = 22, color = "currentColor", sw = 1.9) => {
  const C = L[name];
  if (!C) throw new Error("no icon " + name);
  return renderToStaticMarkup(React.createElement(C, { size, color, strokeWidth: sw, "aria-hidden": true }));
};

export const fontCss = () => {
  const f = (fam, w, file, range, style = "normal") => `@font-face{font-family:"${fam}";font-weight:${w};font-style:${style};font-display:block;src:url("file://${file}") format("woff2");unicode-range:${range};}`;
  const TH = "U+0E01-0E5B,U+200C-200D,U+25CC", LAT = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
  let css = "";
  for (const w of [400, 500, 600, 700]) {
    css += f("Plex", w, `${FS}/ibm-plex-sans-thai/files/ibm-plex-sans-thai-thai-${w}-normal.woff2`, TH);
    const lw = w === 500 ? 400 : w;   // ชุดละตินมีเฉพาะ 400/600/700
    css += f("Plex", w, `${FS}/ibm-plex-sans-thai/files/ibm-plex-sans-thai-latin-${lw}-normal.woff2`, LAT);
  }
  for (const w of [600, 700]) css += f("Serif", w, `${FS}/noto-serif-thai/files/noto-serif-thai-thai-${w}-normal.woff2`, TH);
  for (const w of [600, 700]) css += f("Serif", w, `${FS}/cormorant-garamond/files/cormorant-garamond-latin-${w}-normal.woff2`, LAT);
  return css;
};

export const baseCss = () => `
${fontCss()}
:root{--navy:#0f2a3f;--navy-deep:#0b1f2f;--em:#0f5c4a;--em2:#1e7a61;--em-soft:#e3eee9;--gold:#d4af61;--gold-l:#f3de9c;--gold-d:#a8843f;--gold-ink:#8a6a2f;--gold-soft:#f7edcf;--cream:#faf7f0;--ink:#13202b;--muted:#5b6670;--line:#e7e1d3;--sky-soft:#e1e8ee;--rose-soft:#f4e1da;--rose:#b4412f;}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#d9d6cc}
body{font-family:"Plex","Noto Sans Thai",sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}
.page{position:relative;width:794px;height:1123px;margin:0 auto 24px;background:var(--cream);overflow:hidden;page-break-after:always;break-after:page}
@media print{html,body{background:none}.page{margin:0}}
.serif{font-family:"Serif","Plex",serif}
.hero{position:relative;color:#faf7f0;overflow:hidden;background:var(--navy-deep)}
.hero::after{content:"";position:absolute;left:-10%;right:-10%;bottom:-70px;height:120px;background:var(--cream);border-radius:50%}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(212,175,97,.35) 1.6px,transparent 1.7px);background-size:22px 22px;mask-image:linear-gradient(90deg,transparent 40%,#000 75%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 75%,transparent);opacity:.7}
.gold{background:linear-gradient(90deg,#f3de9c,#d4af61 55%,#e9c97a);-webkit-background-clip:text;background-clip:text;color:transparent}
.pill{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:9px 20px;font-weight:600;font-size:14px}
.pill.em{background:linear-gradient(180deg,#1e7a61,#0f5c4a);color:#fff;border:1.5px solid var(--gold);box-shadow:0 6px 18px rgba(0,0,0,.25)}
.sec{display:flex;align-items:center;gap:12px;margin:0 0 12px}
.sec .n{flex:none;width:34px;height:34px;border-radius:50%;background:linear-gradient(180deg,#1e7a61,#0f5c4a);color:#fff;font-weight:700;font-size:17px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(15,92,74,.35)}
.sec h2{font-family:"Serif","Plex",serif;font-weight:700;font-size:21px;color:var(--navy);white-space:nowrap}
.sec .rule{flex:1;height:2px;background:linear-gradient(90deg,var(--gold),rgba(212,175,97,0))}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:0 2px 10px rgba(15,42,63,.06)}
.ic{flex:none;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.ic.a{background:var(--em-soft);color:var(--em)}.ic.b{background:var(--gold-soft);color:var(--gold-ink)}.ic.c{background:var(--sky-soft);color:var(--navy)}.ic.d{background:var(--rose-soft);color:var(--rose)}
.ft{font-weight:600;font-size:14.5px;color:var(--navy);line-height:1.25}
.fd{font-size:11.6px;color:var(--muted);line-height:1.5;margin-top:2px}
.chip{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:11.8px;font-weight:600;color:var(--navy);box-shadow:0 1px 4px rgba(15,42,63,.05)}
.chip .i{display:flex;color:var(--em)}
.pager{position:absolute;right:30px;bottom:14px;font-size:11px;color:var(--muted)}
.phone{position:relative;border-radius:34px;background:linear-gradient(160deg,#16384f,#0b1f2f);padding:7px;box-shadow:0 18px 38px rgba(11,31,47,.38),0 0 0 1.5px rgba(212,175,97,.55)}
.phone::before{content:"";position:absolute;top:11px;left:50%;transform:translateX(-50%);width:64px;height:15px;border-radius:10px;background:#0b1f2f;z-index:2}
.phone .scr{display:block;width:100%;border-radius:28px;object-fit:cover;object-position:top;background:#fff}
.note{font-size:10.4px;color:var(--muted);line-height:1.5}
`;

export async function prepAssets(work, { shots, assets }) {
  mkdirSync(work, { recursive: true });
  const out = {};
  for (const n of ["home", "search", "listing", "report", "leads", "calc", "plans", "viewings", "owner", "income", "match", "auspicious", "messages", "services", "svcreport", "mortgage"]) {
    try { const f = join(work, `shot-${n}.jpg`); await sharp(`${shots}/${n}.png`).resize({ width: 520 }).jpeg({ quality: 86 }).toFile(f); out[n] = f; } catch { /* missing shot */ }
  }
  for (const n of ["hero.webp", "house.webp", "villa.webp", "condo.webp", "shophouse.jpg", "land.jpg", "office.jpg", "warehouse.jpg", "hotel.jpg", "retail.jpg", "factory.jpg", "solar.jpg"]) {
    const f = join(work, `img-${n.replace(/\..+$/, "")}.jpg`);
    await sharp(`${assets}/${n}`).resize({ width: n === "hero.webp" ? 1400 : 640 }).jpeg({ quality: 82 }).toFile(f);
    out[n.replace(/\..+$/, "")] = f;
  }
  for (const n of ["logo-full-transparent", "logo-mark-transparent"]) { const f = join(work, `${n}.png`); await sharp(`${ROOT}/public/brand/default/${n}.png`).resize({ width: 520 }).png().toFile(f); out[n] = f; }
  out.qr = await QRCode.toString("https://nspace.live", { type: "svg", margin: 0, color: { dark: "#0f2a3f", light: "#ffffff" } });
  return out;
}

export const phone = (src, w, { h, rot = 0, extra = "" } = {}) => `<div class="phone" style="width:${w}px;transform:rotate(${rot}deg);${extra}"><img class="scr" src="file://${src}" style="${h ? `height:${h}px` : ""}"></div>`;
export const pageHtml = (body, title) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${title}</title><style>${baseCss()}</style></head><body>${body}</body></html>`;

export async function render(html, outDir, base, { png = true } = {}) {
  const { chromium } = require("playwright");
  mkdirSync(outDir, { recursive: true });
  const f = join(outDir, `${base}.html`);
  writeFileSync(f, html);
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  await page.goto("file://" + f, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.pdf({ path: join(outDir, `${base}.pdf`), width: "794px", height: "1123px", printBackground: true, preferCSSPageSize: false, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  const files = [];
  if (png) {
    const n = await page.locator(".page").count();
    for (let i = 0; i < n; i++) { const p = join(outDir, `${base}-${i + 1}.png`); await page.locator(".page").nth(i).screenshot({ path: p }); files.push(p); }
  }
  await b.close();
  return files;
}
