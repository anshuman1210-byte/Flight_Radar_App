// Runs beside the page and keeps a copy of its files, so that the app also opens without a connection.
// With one, every file still comes from the site, so nobody gets stuck on an old version.
const FILES = 'files'; // main.js fills the same store on the first visit

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  const { origin, pathname } = new URL(url);
  if (method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/')) return; // live data is never kept
  event.respondWith(answer(event, pathname));
});

async function answer(event, pathname) {
  try {
    const response = await fetch(event.request);
    if (response.status === 200) {
      const copy = response.clone();
      event.waitUntil(caches.open(FILES).then((files) => files.put(pathname, copy)).catch(() => {})); // the disk may be full
    }
    return response;
  } catch (error) {
    const kept = await caches.open(FILES).then((files) => files.match(pathname));
    if (kept) return kept;
    throw error;
  }
}

// A click on a message opens its flight, in the page if that is still there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openFlight(event.notification.data));
});

async function openFlight({ id, link }) {
  const [page] = await self.clients.matchAll({ type: 'window' }); // the one used last
  if (!page) return self.clients.openWindow(`/${link}`);
  page.postMessage({ id, link });
  return page.focus();
}
