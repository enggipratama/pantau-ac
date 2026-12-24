// Cache only the blank offline form. Authenticated pages and API responses stay outside this scope.
const form = new URL("index.html", self.registration.scope).href;
const cacheName = "pantau-ac-blank-hm-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const response = await fetch(form, { credentials: "omit", cache: "reload" });
      if (
        !response.ok ||
        response.redirected ||
        !(await response.clone().text()).includes("ac-manual-hm")
      )
        throw Error("Form unavailable");
      await (await caches.open(cacheName)).put(form, response);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.method === "GET" && event.request.url === form)
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(form)) || fetch(event.request)),
    );
});
