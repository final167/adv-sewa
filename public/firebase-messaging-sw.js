/* Push notifications when the app is closed / in background. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBkWS3OmsoVVjj-iF34DJoGmnIMaOlyWB8',
  authDomain: 'adv-sewa.firebaseapp.com',
  projectId: 'adv-sewa',
  storageBucket: 'adv-sewa.firebasestorage.app',
  messagingSenderId: '364176049443',
  appId: '1:364176049443:web:23c05ffd06b087e3563896',
});

const messaging = firebase.messaging();

// Server sends data-only messages; we show the notification here.
messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  self.registration.showNotification(d.title || 'Adv Sewa', {
    body: d.body || '',
    icon: '/favicon.ico',
    tag: 'advsewa',
    renotify: true,
    data: { url: d.url || '/notifications' },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});
