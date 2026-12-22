/*
 * Copia locale del sito: dopo la prima visita si apre anche con rete ballerina.
 *
 * Tre comportamenti, tutti con la copia locale per prima cosi' l'app si apre subito anche con rete lenta:
 *  - pagina, CSS e JS: si apre la copia, intanto in sottofondo si scarica la nuova. Le versioni nuove
 *    arrivano con un nuovo CACHE_VERSION: il nuovo service worker le scarica tutte insieme e l'app
 *    mostra "C'e' una versione nuova";
 *  - fermate, icone e Leaflet: la copia, e in sottofondo si aggiornano;
 *  - tessere della mappa (OpenStreetMap): le ultime 700 viste restano salvate, rinnovate dopo 3 giorni.
 * Gli orari (/api/) non vengono mai salvati: devono essere freschi.
 */

const CACHE_VERSION = "roma-mobility-v51";
const TILE_CACHE = "roma-mobility-tiles"; // non cambia con le versioni: le tessere restano
const TILE_MAX = 1500;
const TILE_FRESH_MS = 3 * 24 * 3600 * 1000;
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "i18n.js",
  "vendor/maplibre/maplibre-gl.js",
  "vendor/maplibre/maplibre-gl.css",
  "map-adapter.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/logo-light.webp",
  "icons/logo-dark.webp",
  "icons/icon-maskable-512.png",
  "icons/badge-96.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "data/fermate-roma.json",
  "data/fermate-cotral.json",
  "data/stazioni.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION && key !== TILE_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function save(request, response) {
  if (response && response.ok) {
    const copy = response.clone();
    caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
  }
  return response;
}

// Tessere della mappa: la copia subito; se ha piu' di 3 giorni se ne scarica una nuova in sottofondo.
async function tileResponse(event, request) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);
  const fresh = () =>
    fetch(request).then(async (response) => {
      if (response && response.ok && response.type !== "opaque") {
        await cache.put(request, response.clone());
        // Ogni tanto si fa pulizia: si tengono le ultime TILE_MAX.
        if (Math.random() < 0.05) {
          const keys = await cache.keys();
          if (keys.length > TILE_MAX) await Promise.all(keys.slice(0, keys.length - TILE_MAX).map((key) => cache.delete(key)));
        }
      }
      return response;
    });
  if (cached) {
    const age = Date.now() - (Date.parse(cached.headers.get("date")) || 0);
    if (age > TILE_FRESH_MS) event.waitUntil(fresh().catch(() => {}));
    return cached;
  }
  return fresh();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Mappa OpenFreeMap: tessere vettoriali, caratteri e sprite si tengono; lo stile e l'indice delle tessere (JSON) no,
  // perche' cambiano di versione e una copia vecchia punterebbe a tessere che non ci sono piu'.
  if (url.hostname === "tiles.openfreemap.org" && /(\.pbf|\.png|\.webp)$|\/fonts\/|\/sprites\//.test(url.pathname)) {
    event.respondWith(tileResponse(event, request).catch(() => fetch(request)));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Tutto il resto del sito: la copia locale per prima, in sottofondo si scarica la versione corrente.
  event.respondWith(
    caches.match(request).then((cached) => {
      // "no-cache": la copia nel browser si ricontrolla sempre (una richiesta leggera), mai servita a occhi chiusi.
      const network = fetch(request, { cache: "no-cache" })
        .then((response) => save(request, response))
        .catch(() => cached || caches.match("index.html"));
      if (cached) event.waitUntil(network);
      return cached || network;
    }),
  );
});

// Notifiche vere (Web Push) dal Worker di Cloudflare: arrivano anche ad app chiusa.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch (error) {
    data = { title: "Rome Stop", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(self.registration.showNotification(data.title || "Rome Stop", {
    body: data.body || "",
    icon: "icons/icon-192.png",
    badge: "icons/badge-96.png",
    vibrate: [180, 90, 180],
    tag: data.tag || undefined,
    data: { url: data.url || "/" },
  }));
});

// Toccando la notifica si apre (o torna davanti) l'app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data && event.notification.data.url ? event.notification.data.url : "/", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const client of list) if ("focus" in client) return client.focus();
    return self.clients.openWindow(url);
  }));
});
