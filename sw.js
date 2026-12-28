const prefix = "weemovies-shell-";
const cacheName = prefix + "47";
const shell = [
  "./",
  "index.html",
  "app.js",
  "assets/player-controls.js",
  "assets/player-overlay.js",
  "assets/sports.js",
  "assets/tv-player.html",
  "assets/tv-player.js",
  "style.css",
  "catalog.js",
  "discover.json",
  "assets/wee.svg",
  "assets/font.woff2",
  "assets/supabase.js",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "manifest.webmanifest",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(shell.map((path) => new Request(path, { cache: "reload" }))),
      )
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
  const path = url.href.slice(self.registration.scope.length);
  if (
    !shell.includes(path || "./") &&
    !/^assets\/[\w-]+\.(jpg|png)$/.test(path)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const stored = await cache.match(url.href);
      if (stored) return stored;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(url.href, response.clone());
      return response;
    })(),
  );
});
