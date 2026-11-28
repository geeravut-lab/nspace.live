// NSpace service worker — แคชเฉพาะหน้า offline และไอคอน (ห้ามแคชหน้าที่มีข้อมูลของผู้ใช้)
const CACHE = "ns-shell-v2";
const ASSETS = ["/offline.html", "/brand/default/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  const path = new URL(req.url).pathname;
  // ห้ามแตะเส้นทางล็อกอิน/API (ให้เบราว์เซอร์จัดการเอง กัน cookie/redirect ผิดพลาดบนมือถือ)
  if (path.startsWith("/auth/") || path.startsWith("/sso/") || path.startsWith("/api/") || path.startsWith("/login")) return;
  e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});
