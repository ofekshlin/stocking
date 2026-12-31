/* Stocking service worker: basic offline read cache (SHL-87).
   - Static assets (/_next/static, icons): cache-first.
   - Page navigations: network-first, falling back to the cached page, then /offline.
   - Never caches API/auth responses.
   - Never caches the share target or receipt pages (SHL-145): shared receipt links can contain access tokens. */
const VERSION = "v2";
const STATIC_CACHE = "stocking-static-" + VERSION;
const PAGE_CACHE = "stocking-pages-" + VERSION;
const PRECACHE = [
  "/offline",
  "/inventory",
  "/shopping",
  "/recipes",
  "/household",
  "/scan",
  "/settings",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((cache) =>
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => undefined))),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(keys.filter((k) => k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)));
      for (const name of keys.filter((k) => k === STATIC_CACHE || k === PAGE_CACHE)) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) {
          if (isPrivatePath(new URL(req.url).pathname)) await cache.delete(req);
        }
      }
    }).then(() => self.clients.claim()),
  );
});

function isPrivatePath(pathname) {
  return pathname === "/share" || pathname.startsWith("/share/") || pathname === "/receipts" || pathname.startsWith("/receipts/");
}

async function networkOnlyPage(request) {
  try {
    return await fetch(request);
  } catch (err) {
    const offline = await caches.match("/offline");
    if (offline) return offline;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirstPage(request, url) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok && !res.redirected && !isPrivatePath(url.pathname)) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = (isPrivatePath(url.pathname) ? null : await cache.match(request, { ignoreSearch: true })) || (await cache.match("/offline"));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    if (isPrivatePath(url.pathname)) {
      event.respondWith(networkOnlyPage(request));
      return;
    }
    event.respondWith(networkFirstPage(request, url));
    return;
  }
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(cacheFirst(request));
  }
});

// Web Push (SHL-135): show notifications sent by the server and open the related screen on tap.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Stocking";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      dir: "rtl",
      lang: "he",
      tag: data.tag || undefined,
      data: { url: data.url || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/notifications", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
