import { NetworkFirst } from 'workbox-strategies';

/** Cache for app page HTML: an offline fallback only. */
export const PAGES_CACHE = 'pages';

/** App pages served through the service worker: home, lists, todos and the calendar. */
export function isAppPage(url: URL): boolean {
    return (
        url.pathname === '/' ||
        url.pathname.startsWith('/list') ||
        url.pathname.startsWith('/todo') ||
        url.pathname === '/calendar'
    );
}

/**
 * Pages must come from the network: HTML from an older build points at hashed
 * /_nuxt assets that are gone after a deploy, which leaves a blank screen.
 * The cache is only an offline fallback, then /offline.html.
 */
export function createPageStrategy(): NetworkFirst {
    return new NetworkFirst({
        cacheName: PAGES_CACHE,
        plugins: [
            {
                handlerDidError: async () => (await caches.match('/offline.html')) ?? undefined,
            },
        ],
    });
}
