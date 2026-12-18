/* Service worker : l'app fonctionne hors ligne, utile quand le reseau passe mal en salle.
   Apres chaque mise a jour des fichiers, incremente VERSION pour forcer le rafraichissement. */

const VERSION = "muscu-v5";
const FICHIERS = [
  "./",
  "./index.html",
  "./styles.css",
  "./programmes.js",
  "./store.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icone-192.png",
  "./icone-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request).then((rep) => {
      if (rep) {
        // On rafraichit en arriere-plan pour la prochaine ouverture.
        fetch(e.request).then((net) => {
          if (net && net.ok) caches.open(VERSION).then((c) => c.put(e.request, net.clone()));
        }).catch(() => {});
        return rep;
      }
      return fetch(e.request).catch(() => caches.match("./index.html"));
    })
  );
});
