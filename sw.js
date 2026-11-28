/**
 * Service worker: makes the guide work offline.
 *
 * Every path is relative to this file, so the site works from a domain root
 * or from a sub-path (for example a GitHub Pages project site).
 */

const VERSION = 'v3';
const CACHE_NAME = `farmingdale-lunch-guide-${VERSION}`;

// Keep in sync with the files on disk — tests/sw.test.js fails if a module is missing.
const PRECACHE_URLS = [
    './',
    'index.html',
    'manifest.json',
    'css/styles.css',
    'data/restaurants.json',
    'icons/icon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'js/theme-init.js',
    'js/main.js',
    'js/config.js',
    'js/lib/dom.js',
    'js/lib/format.js',
    'js/lib/schedule.js',
    'js/lib/utils.js',
    'js/services/api.js',
    'js/services/storage.js',
    'js/core/favorites.js',
    'js/core/filters.js',
    'js/core/url-state.js',
    'js/ui/compare.js',
    'js/ui/detail-dialog.js',
    'js/ui/dialog.js',
    'js/ui/favorites-panel.js',
    'js/ui/filter-bar.js',
    'js/ui/restaurant-list.js',
    'js/ui/settings.js',
    'js/ui/shortcuts.js',
    'js/ui/theme.js',
    'js/ui/toast.js'
];

const OFFLINE_IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180"><rect fill="#ddd" width="400" height="180"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#666" font-family="sans-serif" font-size="18">Photo unavailable offline</text></svg>';

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(names => Promise.all(
                names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))
            ))
            .then(() => self.clients.claim())
    );
});

async function putInCache(request, response) {
    if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
    }
    return response;
}

/** Fresh when online, cached when not: for the page and the restaurant data. */
async function networkFirst(request, fallbackUrl) {
    try {
        return await putInCache(request, await fetch(request));
    } catch (error) {
        const cached = await caches.match(request, { ignoreSearch: true })
            || (fallbackUrl && await caches.match(fallbackUrl));
        if (cached) {
            return cached;
        }
        throw error;
    }
}

/** Instant from cache, refreshed in the background: for scripts, styles and icons. */
async function staleWhileRevalidate(request) {
    const cached = await caches.match(request);
    const refresh = fetch(request).then(response => putInCache(request, response));

    if (cached) {
        refresh.catch(() => {}); // offline: keep serving the cached copy
        return cached;
    }
    return refresh;
}

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') {
        return;
    }

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) {
        // Remote photos are not cached; show a placeholder when they cannot load.
        if (request.destination === 'image') {
            event.respondWith(
                fetch(request).catch(() => new Response(OFFLINE_IMAGE, { headers: { 'Content-Type': 'image/svg+xml' } }))
            );
        }
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request, 'index.html'));
    } else if (url.pathname.endsWith('.json')) {
        event.respondWith(networkFirst(request));
    } else {
        event.respondWith(staleWhileRevalidate(request));
    }
});

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
