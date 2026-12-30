// Service Worker for Push Notifications + Offline Caching

var CACHE_NAME = 'vocab-study-v14';
var STATIC_ASSETS = [
  './',
  './manifest.json',
  './favicon.svg',
  './apple-touch-icon.png',
  './icon-192.svg',
  './icon-512.svg'
];

// Install: cache static assets + pre-cache all JS/CSS from the page
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(STATIC_ASSETS).catch(function() {});
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

// On first activation, pre-cache all JS/CSS chunks from the current page
self.addEventListener('message', function(event) {
  if (event.data && event.data.type === 'PRECACHE_ASSETS') {
    var urls = event.data.urls || [];
    caches.open(CACHE_NAME).then(function(cache) {
      urls.forEach(function(url) {
        cache.match(url).then(function(cached) {
          if (!cached) {
            fetch(url).then(function(response) {
              if (response.ok) cache.put(url, response);
            }).catch(function() {});
          }
        });
      });
    });
  }
});

// Activate: clean ALL caches and claim clients immediately
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(names) {
      return Promise.all(
        names.map(function(name) {
          return caches.delete(name);
        })
      );
    }).then(function() {
      return caches.open(CACHE_NAME);
    }).then(function() {
      return self.clients.claim();
    })
  );
});

// Fetch: cache-first for static assets, network-first for API calls
self.addEventListener('fetch', function(event) {
  var url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip chrome-extension and other non-http(s) schemes
  if (!url.protocol.startsWith('http')) return;

  // Google Fonts: cache-first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(event.request).then(function(cached) {
        if (cached) return cached;
        return fetch(event.request).then(function(response) {
          if (response.ok) {
            var clone = response.clone();
            caches.open(CACHE_NAME).then(function(cache) {
              cache.put(event.request, clone).catch(function() {});
            });
          }
          return response;
        }).catch(function() {
          return new Response('', { status: 408 });
        });
      })
    );
    return;
  }

  // API calls (supabase): network-first
  if (url.hostname.includes('supabase') || url.pathname.includes('/functions/') || url.pathname.includes('/rest/')) {
    event.respondWith(
      fetch(event.request).catch(function() {
        return caches.match(event.request).then(function(cached) {
          return cached || new Response(JSON.stringify({ error: 'Offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        });
      })
    );
    return;
  }

  // JS/CSS: network-first (gets fresh chunks after deploy, falls back to cache offline)
  var isJSorCSS = /\.(js|css)(\?|$)/.test(url.pathname);
  if (isJSorCSS) {
    event.respondWith(
      fetch(event.request).then(function(response) {
        if (response.ok) {
          var clone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, clone).catch(function() {});
          });
        }
        return response;
      }).catch(function() {
        return caches.match(event.request).then(function(cached) {
          return cached || new Response('', { status: 408 });
        });
      })
    );
    return;
  }

  // Images/fonts: cache-first (content-addressed, never change)
  var isStaticAsset = /\.(png|jpg|jpeg|svg|ico|woff2?|ttf|eot)(\?|$)/.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then(function(cached) {
        if (cached) return cached;
        return fetch(event.request).then(function(response) {
          if (response.ok) {
            var clone = response.clone();
            caches.open(CACHE_NAME).then(function(cache) {
              cache.put(event.request, clone).catch(function() {});
            });
          }
          return response;
        }).catch(function() {
          return new Response('', { status: 408 });
        });
      })
    );
    return;
  }

  // HTML pages: network-first with cache fallback
  event.respondWith(
    fetch(event.request).then(function(response) {
      if (response.ok) {
        var clone = response.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, clone);
        });
      }
      return response;
    }).catch(function() {
      return caches.match(event.request).then(function(cached) {
        return cached || caches.match('./index.html');
      });
    })
  );
});

// Push notification handling (ST-11).
// The server only knows the hour. The app leaves a note on this device
// (src/lib/reminder-snapshot.ts) saying what is really waiting, and the words
// below come from that note. A push must always show something (browsers
// withdraw the permission otherwise), so on a break, a rest day or a day that
// is already secured the notice is a quiet one that asks for nothing.
function readSnapshot() {
  return new Promise(function(resolve) {
    try {
      var open = indexedDB.open('voca-reminder', 1);
      open.onupgradeneeded = function() { open.result.createObjectStore('kv'); };
      open.onerror = function() { resolve(null); };
      open.onsuccess = function() {
        try {
          var req = open.result.transaction('kv', 'readonly').objectStore('kv').get('snapshot');
          req.onsuccess = function() { open.result.close(); resolve(req.result || null); };
          req.onerror = function() { resolve(null); };
        } catch (e) { resolve(null); }
      };
    } catch (e) { resolve(null); }
  });
}
function pl(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
// REMINDER-TEXT-START (same rules as reminderText in src/lib/reminder-snapshot.ts)
function reminderText(s, today, weekday) {
  if (!s) return { body: 'A few minutes of practice keeps your streak going.', quiet: false };
  if (s.vacations.some(function(v) { return v.from <= today && today <= v.to; }))
    return { body: 'You are on a break. Nothing is expected today.', quiet: true };
  if (s.day === today && s.secured) return { body: 'Your streak is secured for today. Nothing more is needed.', quiet: true };
  if (s.restDays.indexOf(weekday) !== -1) return { body: 'Rest day: nothing is needed today.', quiet: true };
  if (s.paused > 0) return { body: pl(s.paused, 'card') + ' left in your lesson.', quiet: false };
  var due = 0;
  Object.keys(s.due || {}).forEach(function(d) { if (d <= today) due += s.due[d]; });
  if (s.streak > 0 && s.nextLeft === 1 && s.day < today) return { body: 'One study day to reach ' + s.nextName + '.', quiet: false };
  if (due > 0) return { body: pl(due, s.item) + ' ready for review.', quiet: false };
  return { body: 'A few minutes of practice keeps your streak going.', quiet: false };
}
// REMINDER-TEXT-END
function localKey(d) {
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

self.addEventListener('push', function(event) {
  event.waitUntil(readSnapshot().then(function(snap) {
    var now = new Date();
    var text;
    try { text = reminderText(snap, localKey(now), now.getDay()); }
    catch (e) { text = { body: 'A few minutes of practice keeps your streak going.', quiet: false }; }
    return self.registration.showNotification('Vocabulary Study', {
      body: text.body,
      icon: './apple-touch-icon.png',
      badge: './favicon.svg',
      tag: 'study-reminder',          // one reminder at a time, never a pile
      renotify: !text.quiet,
      silent: text.quiet,
      requireInteraction: false,
      data: { url: self.registration.scope }
    });
  }));
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  var url = self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clients) {
      for (var i = 0; i < clients.length; i++) {
        // The app re-reads today's state whenever it comes to the front.
        if (clients[i].url.indexOf(url) === 0) return clients[i].focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
