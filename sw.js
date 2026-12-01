// Offline cache. Bump VERSION whenever any app file changes so phones pick up the update.
const VERSION = "pf4-v6";
const FILES = [
  "./", "index.html", "styles.css", "manifest.webmanifest", "data/spots.json", "data/scenarios.json",
  "src/app.js", "src/store.js", "src/cloud.js",
  "src/core/range.js", "src/core/spot.js", "src/core/scoring.js", "src/core/learning.js", "src/core/insights.js", "src/core/scenario.js",
  "src/ui/dom.js", "src/ui/quiz.js", "src/ui/ranges.js", "src/ui/stats.js", "src/ui/table.js",
  "icons/icon.svg", "icons/icon-180.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first for app files (so updates show up when online), cache as fallback offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
