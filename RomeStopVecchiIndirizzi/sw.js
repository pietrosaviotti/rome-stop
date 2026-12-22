/*
 * Vecchio indirizzo di Rome Stop (ex Roma Mobility e Own Rome).
 *
 * Chi aveva aperto l'app da qui ha un Service Worker che serve la vecchia pagina dalla memoria del telefono.
 * Questo file lo sostituisce: appena si attiva svuota la memoria, si cancella e ricarica le pagine aperte,
 * cosi' compare l'avviso del cambio di indirizzo. Poi non resta niente di registrato.
 */
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: "window" });
    windows.forEach((client) => client.navigate(client.url));
  })());
});

// Nessuna richiesta viene intercettata: tutto va in rete.
