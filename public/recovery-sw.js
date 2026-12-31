const cacheName = "culture-spot-recovery-v0.11.0-student-auth";
const scope = new URL(self.registration.scope);
const shell = new URL("./", scope).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.add(new Request(shell, { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("culture-spot-recovery-") && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin) return;

  if (request.mode === "navigate" && (url.pathname === scope.pathname || url.pathname === scope.pathname + "index.html")) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const saved = await cache.match(shell);
      if (saved && !self.navigator.onLine) return saved;
      try {
        const response = await fetch(request, saved ? { signal: AbortSignal.timeout(3000) } : {});
        if (response.ok) {
          try { await cache.put(shell, response.clone()); } catch {}
          return response;
        }
        return response.status >= 500 ? saved ?? response : response;
      } catch {
        return saved ?? Response.error();
      }
    })());
    return;
  }

  if (request.destination === "image" && url.pathname.startsWith(scope.pathname + "assets/")) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const key = new URL(url.pathname, scope).href;
      const saved = await cache.match(key);
      if (saved && !url.search) return saved;
      try {
        const response = await fetch(request);
        if (response.ok) {
          try { await cache.put(key, response.clone()); } catch {}
        }
        return response;
      } catch {
        return saved ?? Response.error();
      }
    })());
  }
});
