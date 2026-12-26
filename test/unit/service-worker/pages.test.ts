import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAGES_CACHE, createPageStrategy, isAppPage } from '../../../app/service-worker/pages';

// Workbox reads the service worker global `self` when it loads.
vi.hoisted(() => {
    const scope = globalThis as {
        self?: unknown;
        location?: unknown;
        FetchEvent?: unknown;
        ExtendableEvent?: unknown;
    };
    scope.self ??= globalThis;
    scope.location ??= new URL('https://tickup.test/');
    // Workbox checks `instanceof FetchEvent`; nothing here is one.
    scope.FetchEvent ??= class FetchEvent extends Event {};
    scope.ExtendableEvent ??= class ExtendableEvent extends Event {
        pending: Promise<unknown>[] = [];
        waitUntil(promise: Promise<unknown>) {
            this.pending.push(promise);
        }
    };
});

/** Minimal in-memory Cache Storage, enough for workbox strategies. */
function createCacheStorage() {
    const stores = new Map<string, Map<string, Response>>();
    const open = async (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
            match: async (request: RequestInfo) => {
                const url = typeof request === 'string' ? request : request.url;
                return store.get(new URL(url, 'https://tickup.test').href)?.clone();
            },
            put: async (request: RequestInfo, response: Response) => {
                const url = typeof request === 'string' ? request : request.url;
                store.set(new URL(url, 'https://tickup.test').href, response.clone());
            },
            delete: async (request: RequestInfo) => {
                const url = typeof request === 'string' ? request : request.url;
                return store.delete(new URL(url, 'https://tickup.test').href);
            },
            keys: async () => [...store.keys()].map((url) => new Request(url)),
        };
    };
    return {
        open,
        has: async (name: string) => stores.has(name),
        delete: async (name: string) => stores.delete(name),
        keys: async () => [...stores.keys()],
        match: async (request: RequestInfo) => {
            for (const name of stores.keys()) {
                const hit = await (await open(name)).match(request);
                if (hit) return hit;
            }
            return undefined;
        },
    };
}

function html(body: string) {
    return new Response(`<html>${body}</html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
    });
}

async function handle(url: string) {
    const event = new ExtendableEvent('fetch') as ExtendableEvent & { pending: Promise<unknown>[] };
    const response = await createPageStrategy().handle({ request: new Request(url), event });
    await Promise.all(event.pending);
    return response;
}

describe('service worker page caching', () => {
    let cacheStorage: ReturnType<typeof createCacheStorage>;

    beforeEach(() => {
        cacheStorage = createCacheStorage();
        vi.stubGlobal('caches', cacheStorage);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('serves the new build instead of cached HTML from an older build', async () => {
        const page = 'https://tickup.test/list/1';
        await (await cacheStorage.open(PAGES_CACHE)).put(page, html('old build'));
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => html('new build')),
        );

        const response = await handle(page);

        expect(await response.text()).toContain('new build');
    });

    it('falls back to the cached page when offline', async () => {
        const page = 'https://tickup.test/todo/1';
        await (await cacheStorage.open(PAGES_CACHE)).put(page, html('cached page'));
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => Promise.reject(new TypeError('offline'))),
        );

        const response = await handle(page);

        expect(await response.text()).toContain('cached page');
    });

    it('falls back to the offline page when offline with nothing cached', async () => {
        await (await cacheStorage.open('precache')).put('/offline.html', html('offline'));
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => Promise.reject(new TypeError('offline'))),
        );

        const response = await handle('https://tickup.test/');

        expect(await response.text()).toContain('offline');
    });

    it('only handles app pages', () => {
        expect(isAppPage(new URL('https://tickup.test/'))).toBe(true);
        expect(isAppPage(new URL('https://tickup.test/list/5'))).toBe(true);
        expect(isAppPage(new URL('https://tickup.test/todo/5'))).toBe(true);
        expect(isAppPage(new URL('https://tickup.test/calendar?date=2026-12-26'))).toBe(true);
        expect(isAppPage(new URL('https://tickup.test/_nuxt/entry.js'))).toBe(false);
        expect(isAppPage(new URL('https://tickup.test/api/todos'))).toBe(false);
    });
});
