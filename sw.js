// Service worker: guarda el código de la app para que funcione sin conexión.
// Al cambiar cualquier archivo de la lista, sube VERSION para que el móvil descargue lo nuevo.
// Solo toca peticiones del propio sitio: las de api.github.com (datos privados) nunca se guardan aquí.

const VERSION = 'v17';
const CACHE = `tareas-${VERSION}`;
const ARCHIVOS = [
  './',
  './index.html',
  './muestra.html',
  './manifest.webmanifest',
  './css/tema.css',
  './css/piezas.css',
  './css/pantallas.css',
  './js/app.js',
  './js/db.js',
  './js/tareas.js',
  './js/github.js',
  './js/ajustes.js',
  './js/anadir.js',
  './js/inicio.js',
  './js/formato.js',
  './js/practicas.js',
  './js/correo.js',
  './js/dialogo.js',
  './js/tiempo.js',
  './js/calendario.js',
  './js/mes.js',
  './js/noticias.js',
  './js/reajuste.js',
  './js/estudio.js',
  './js/plan.js',
  './js/dia.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' = siempre de la red. Pages deja reutilizar archivos 10 min y se colaban viejos en la versión nueva.
  const nuevos = ARCHIVOS.map((ruta) => new Request(ruta, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(nuevos)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la caché; si no está, la red. Las páginas sin conexión caen en index.html.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).catch(() => {
      if (e.request.mode === 'navigate') return caches.match('./index.html');
      return Response.error();
    })),
  );
});
