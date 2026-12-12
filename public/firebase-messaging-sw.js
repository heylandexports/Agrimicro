/* AgriGrow – Farmer Portal: FCM background message handler.
 *
 * Keep this file free of build-time imports; it runs as-is from /public.
 * The Firebase config is injected at runtime by the Cloud Functions notification
 * path, so no key is bundled here. Messages that arrive while the tab is in the
 * background are shown as a system notification; while it is open, the in-app
 * Notification Center already updates from Firestore. */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = {}
  }
  const notification = payload.notification || payload
  const title = notification.title || 'AgriGrow'
  const options = {
    body: notification.body || 'You have a new update in your farmer portal.',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    data: { link: (payload.data && payload.data.link) || '/app/notifications' },
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/app/notifications'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(link)
          return client.focus()
        }
      }
      return self.clients.openWindow(link)
    }),
  )
})
