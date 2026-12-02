// Offline cache. Bump VERSION whenever any app file changes so phones pick up the update.
const VERSION = "pf4-v12";
const FILES = [
  "./", "index.html", "styles.css", "manifest.webmanifest", "spots.json", "scenarios.json",
  "app.js", "store.js", "cloud.js",
  "range.js", "spot.js", "scoring.js", "learning.js", "insights.js", "scenario.js", "themes.js",
  "cards.js", "holdem.js", "reads.js", "bot.js", "coach.js",
  "dom.js", "quiz.js", "ranges.js", "stats.js", "table.js", "play.js",
  "icon.svg", "icon-180.png", "icon-512.png",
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
