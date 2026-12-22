// Menampilkan notifikasi walaupun aplikasi sedang ditutup. Tidak menyimpan halaman atau data apa pun.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));
self.addEventListener('push', ev => {
  let d = {}; try { d = ev.data.json(); } catch {}
  ev.waitUntil(self.registration.showNotification(d.judul || 'Prospek DIPO', { body: d.isi || '', icon: '/ikon-192.png', badge: '/ikon-lencana.png', tag: d.tag || 'dipo', renotify: true, data: { buka: d.buka || '' } }));
});
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const buka = ev.notification.data?.buka || '';
  ev.waitUntil((async () => {
    const j = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).origin === self.location.origin);
    if (!j) return self.clients.openWindow('/' + buka);
    j.postMessage({ buka }); return j.focus();
  })());
});
