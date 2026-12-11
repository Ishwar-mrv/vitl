// Service Worker for Push Notifications (Vision Learn)
self.addEventListener('push', function (event) {
  let payload = {
    title: 'Vision Learn',
    body: 'You have a new update from Vision Institute.',
    url: '/notifications',
    type: 'info',
    tag: undefined,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: parsed.title || payload.title,
          body: parsed.body || payload.body,
          url: parsed.url || payload.url,
          type: parsed.type || payload.type,
          tag: parsed.tag || undefined,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const ACTION_LABEL_BY_TYPE = {
    test: 'Open Tests',
    assignment: 'Open Assignments',
    assignment_graded: 'View Grade',
    material: 'Open Materials',
    schedule: 'Open Calendar',
    fee_payment: 'View Fees',
    fee_reminder: 'Pay Fees',
    attendance: 'View Attendance',
    attendance_reminder: 'Check Attendance',
    daily_absent_reminder: 'Check Attendance',
    daily_class_reminder: 'View Schedule',
    course_progress: 'Continue Class',
    pending_course_reminder: 'Resume Learning',
  };

  const primaryActionTitle = ACTION_LABEL_BY_TYPE[payload.type] || 'View Details';

  const options = {
    body: payload.body,
    badge: '/icons/badge-72.png',
    silent: false,
    vibrate: [100, 50, 100],
    ...(payload.tag ? { tag: payload.tag, renotify: true } : {}),
    data: {
      dateOfArrival: Date.now(),
      primaryKey: '1',
      url: payload.url || '/notifications',
      type: payload.type || 'info',
    },
    actions: [
      {
        action: 'explore',
        title: primaryActionTitle,
        icon: '/icons/badge-72.png',
      },
      {
        action: 'close',
        title: 'Dismiss',
      },
    ],
  };

  const showOsNotification = self.registration
    .showNotification(payload.title, options)
    .catch(() =>
      self.registration.showNotification(payload.title, {
        body: payload.body,
        badge: '/icons/badge-72.png',
        data: options.data,
      })
    );

  event.waitUntil(
    Promise.allSettled([
      showOsNotification,
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          clientList.forEach((client) => {
            try {
              client.postMessage({ type: 'VISION_PUSH_RECEIVED', payload });
            } catch {}
          });
        })
        .catch(() => {}),
    ])
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  if (event.action === 'close' || event.action === 'dismiss') {
    return;
  }

  const rawPath = event.notification.data?.url || '/notifications';
  let resolvedUrl;
  try {
    resolvedUrl = new URL(rawPath, self.location.origin);
  } catch {
    resolvedUrl = new URL('/notifications', self.location.origin);
  }
  // Prevent external open-redirect: force same-origin deep link
  if (resolvedUrl.origin !== self.location.origin) {
    resolvedUrl = new URL('/notifications', self.location.origin);
  }
  const targetUrl = resolvedUrl.href;
  const relativePath = resolvedUrl.pathname + resolvedUrl.search + resolvedUrl.hash;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url === targetUrl && 'focus' in client) {
            return client.focus();
          }
        }

        if (clientList.length > 0) {
          const client = clientList[0];
          let clientPath = '/';
          try {
            clientPath = new URL(client.url).pathname;
          } catch {}

          // If the app shell is already mounted, use instant SPA deep-link routing instead of full reload
          if (clientPath !== '/login' && clientPath !== '/offline') {
            try {
              client.postMessage({ type: 'VISION_DEEP_LINK', url: relativePath });
            } catch {}
          } else if ('navigate' in client) {
            try {
              await client.navigate(targetUrl);
            } catch {}
          }
          if ('focus' in client) {
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
