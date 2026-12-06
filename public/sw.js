// Push only, no caching (no fetch handler). FCM delivers data-only messages from functions/src/index.ts:
// { data: { title, body, url, tag } }. A tap opens the duel.

// the old Firebase addresses forward to .ch: their subscriptions would push twice to whoever turns the bell on there
if (/\.(web\.app|firebaseapp\.com)$/.test(self.location.hostname)) self.registration.unregister();

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', event => {
  const d = readData(event);
  // every push has to show something: browsers revoke or nag otherwise
  event.waitUntil(self.registration.showNotification(d.title || 'Hinterpfupfige', {
    body: d.body || '',
    tag: d.tag, // a newer push for the same duel replaces the older one
    renotify: !!d.tag, // and still buzzes; without a tag this would throw
    icon: '/icon-192.png',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
    const open = wins.find(w => w.url === url);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});

function readData(event) {
  try {
    return event.data?.json().data ?? {};
  } catch {
    return {};
  }
}
