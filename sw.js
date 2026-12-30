const prefix = "weemovies-shell-";
const cacheName = prefix + "64";
// Refresh the document and its executable assets together. A partial deploy
// or failed request must leave the last working offline player intact.
const bundle = [
  "index.html",
  "app.js",
  "assets/studio.js",
  "assets/studio.css",
  "assets/connect.js",
  "assets/companion.js",
  "assets/companion.css",
  "assets/browse.css",
  "assets/player-plus.js",
  "assets/player-controls.js",
  "assets/player-overlay.js",
  "assets/tv-navigation.js",
  "assets/sports.js",
  "assets/tv-player.html",
  "assets/tv-player.js",
  "style.css",
  "catalog.js",
  "assets/supabase.js",
];
const shell = [
  ...bundle,
  "discover.json",
  "assets/wee.svg",
  "assets/font.woff2",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "manifest.webmanifest",
];
const requests = (paths, cache, signal) =>
  paths.map(
    (path) =>
      new Request(new URL(path, self.registration.scope), { cache, signal }),
  );
let refreshing;
async function refresh(cache) {
  // Cache.addAll commits all successful responses as one batch. Revalidate
  // with the HTTP cache so unchanged assets need not be downloaded again.
  if (!refreshing) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    refreshing = cache
      .addAll(requests(bundle, "no-cache", controller.signal))
      .finally(() => {
        clearTimeout(timeout);
        refreshing = undefined;
      });
  }
  await refreshing;
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(requests(shell, "reload")))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  url.hash = "";
  if (event.request.mode === "navigate") url.search = "";
  const path = url.href.slice(self.registration.scope.length) || "index.html";
  if (!shell.includes(path) && !/^assets\/[\w-]+\.(jpg|png)$/.test(path))
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      // Never turn protected-frame navigations into app navigations. Keep
      // title IDs and authentication query parameters out of cache keys.
      if (event.request.mode === "navigate" && path === "index.html") {
        try {
          await refresh(cache);
        } catch {
          // Offline or deploying. Use the previous complete bundle below.
        }
      }
      const key = new URL(path, self.registration.scope).href;
      const stored = await cache.match(key);
      if (stored && bundle.includes(path)) {
        // A tab can reuse scripts from its in-memory HTTP cache on navigation
        // even after Cache Storage has replaced them. Keep one source of truth.
        const headers = new Headers(stored.headers);
        headers.set("Cache-Control", "no-store");
        headers.delete("Content-Encoding");
        headers.delete("Content-Length");
        return new Response(stored.body, { headers });
      }
      if (stored) return stored;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    })(),
  );
});
