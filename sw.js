const CACHE = "tsh-v4";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("tsh-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const save = (key, res) => { const copy = res.clone(); return caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}); };

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET") return;
  if (url.origin === location.origin) {
    /* Avval tarmoq; kalitda ?so'rov yo'q, shuning uchun offline'da oxirgi nusxa topiladi */
    const key = url.origin + url.pathname;
    e.respondWith(fetch(request)
      .then((res) => { if (res.ok) e.waitUntil(save(key, res)); return res; })
      .catch(async () => (await caches.match(key)) || Response.error()));
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => { if (res.ok || res.type === "opaque") e.waitUntil(save(request, res)); return res; })));
  }
});
