// Lets the app open without internet once it has been opened before.
// Only the app's own files are kept. Your photos and videos are never cached or sent anywhere.
const CACHE = "avm-v2";
const SHELL = ["./", "./index.html", "./app.js", "./manifest.json", "./icon.svg", "./icon-180.png", "./icon-512.png",
  "./lib/exifr.js", "./lib/mp4-muxer.js", "./fonts/fonts.css", "./fonts/outfit-latin-400-normal.woff2", "./fonts/outfit-latin-600-normal.woff2",
  "./fonts/outfit-latin-800-normal.woff2", "./fonts/outfit-latin-900-normal.woff2", "./fonts/caveat-latin-600-normal.woff2", "./fonts/vt323-latin-400-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html"))));
});
