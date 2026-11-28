import type { NextConfig } from "next";

/** CSP: สคริปต์/สไตล์ inline ของ Next ต้องใช้ 'unsafe-inline' (ไม่มี eval) · รูปจาก Supabase Storage + ไทล์ OSM · frame เฉพาะ https (URL ตรวจ allow-list ในโค้ดก่อนฝัง) */
const supa = "https://*.supabase.co";
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supa} https://tile.openstreetmap.org https://*.tile.openstreetmap.org`,
  "font-src 'self' data:",
  `connect-src 'self' ${supa} wss://*.supabase.co https://tile.openstreetmap.org https://*.tile.openstreetmap.org`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src https:",
  "media-src 'self' blob: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
].join("; ");
// widget ของพาร์ตเนอร์ฝังได้ (ตัวหน้าตรวจ Referer กับ allowed_origins เอง)
const embedCsp = csp.replace("frame-ancestors 'self'", "frame-ancestors https:");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: 'camera=(), microphone=(self "https://takra.ai" "https://www.takra.ai" "https://aivora-lc.netlify.app"), geolocation=(self), accelerometer=(self), magnetometer=(self), gyroscope=(self)' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // ลายน้ำของรูปประกาศอ่านจากไฟล์ใน public ตอนรัน (ต้องรวมเข้า bundle ของ function)
  outputFileTracingIncludes: { "/api/listings/**": ["./public/brand/default/logo-mark-transparent.png"] },
  serverExternalPackages: ["sharp"],
  async headers() {
    return [
      { source: "/((?!embed/).*)", headers: securityHeaders },
      { source: "/embed/:path*", headers: [...securityHeaders.filter((h) => h.key !== "X-Frame-Options" && h.key !== "Content-Security-Policy"), { key: "Content-Security-Policy", value: embedCsp }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
