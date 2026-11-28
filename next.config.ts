import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), accelerometer=(self), magnetometer=(self), gyroscope=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // ลายน้ำของรูปประกาศอ่านจากไฟล์ใน public ตอนรัน (ต้องรวมเข้า bundle ของ function)
  outputFileTracingIncludes: { "/api/listings/**": ["./public/brand/default/logo-mark-transparent.png"] },
  serverExternalPackages: ["sharp"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
