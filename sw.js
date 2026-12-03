"use strict";
// Hace que «Mi compra» funcione sin conexión. Primero intenta la red (así llegan las versiones nuevas)
// y, si no hay, usa la copia guardada. Cambia VERSION en cada entrega para limpiar copias viejas.
const VERSION = "mi-compra-v2";
const ARCHIVOS = ["./", "index.html", "estilo.css", "motor.js", "sync.js", "app.js", "manifest.webmanifest", "icono-192.png", "icono-512.png", "icono-maskable.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // solo los archivos de la app
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(u.origin + u.pathname, copia)); }
      return r;
    }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("index.html")))
  );
});
