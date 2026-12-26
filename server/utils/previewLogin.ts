import { createHmac, timingSafeEqual } from 'node:crypto';
import { createError } from 'h3';

/*
 * Automatic sign-in to Vercel preview deployments for the admin account.
 *
 * Preview URLs are public and use the production database, so a preview must not sign
 * in whoever opens it. It asks production, where the admin is already signed in:
 *
 *   1. preview     GET /login                    -> production, with a signed request
 *   2. production  GET /preview-login/authorize  -> preview, with a one-time token (admin only)
 *   3. preview     GET /preview-login/callback   -> session cookies, then the requested page
 *
 * The signature stops other *.vercel.app sites from asking for a token. `auto=0` on the
 * login page marks a declined attempt, so it shows the form instead of looping.
 */

const PRODUCTION_URL = 'https://tickup.gregfield.dev';
const PREVIEW_HOST = /^[a-z0-9-]+\.vercel\.app$/;

/** How long a signed request from a preview stays valid. */
export const HANDOFF_TTL_MS = 2 * 60 * 1000;

type Query = Record<string, unknown>;

interface Handoff {
    host: string;
    redirect: string;
    timestamp: string;
}

function signHandoff(secret: string, { host, redirect, timestamp }: Handoff): string {
    return createHmac('sha256', secret)
        .update(JSON.stringify([host, redirect, timestamp]))
        .digest('hex');
}

function isSameSignature(expected: string, received: unknown): boolean {
    if (typeof received !== 'string') return false;
    const a = Buffer.from(expected);
    const b = Buffer.from(received);
    return a.length === b.length && timingSafeEqual(a, b);
}

/** A path on this site, or `/` for anything that could lead to another one. */
export function safeRedirectPath(value: unknown): string {
    if (typeof value !== 'string' || !value.startsWith('/')) return '/';
    const base = 'https://tickup.invalid';
    // The URL parser treats `//`, `/\` and embedded tabs the way browsers do.
    if (!URL.canParse(value, base)) return '/';
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith('//')) return '/';
    return url.pathname + url.search + url.hash;
}

function loginFormPath(redirect: string): string {
    return `/login?${new URLSearchParams({ auto: '0', redirect })}`;
}

export function createHandoffUrl(options: {
    secret: string;
    host: string;
    redirect: string;
    now: number;
}): string {
    const handoff = {
        host: options.host,
        redirect: options.redirect,
        timestamp: String(options.now),
    };
    const params = new URLSearchParams({
        ...handoff,
        signature: signHandoff(options.secret, handoff),
    });
    return `${PRODUCTION_URL}/preview-login/authorize?${params}`;
}

/** Step 1: where a preview's login page should send the visitor, or null to show the form. */
export function previewLoginRedirect(options: {
    vercelEnv: string | undefined;
    secret: string | undefined;
    method: string;
    path: string;
    host: string;
    now: number;
}): string | null {
    const { vercelEnv, secret, method, path, host, now } = options;
    if (vercelEnv !== 'preview' || !secret || method !== 'GET') return null;
    if (path.split('?')[0] !== '/login' || !PREVIEW_HOST.test(host)) return null;

    const query = new URLSearchParams(path.split('?')[1]);
    if (query.get('auto') === '0') return null;

    return createHandoffUrl({
        secret,
        host,
        redirect: safeRedirectPath(query.get('redirect')),
        now,
    });
}

/** Step 2: production checks the request and the account, and returns the URL to go back to. */
export async function issuePreviewLogin(options: {
    vercelEnv: string | undefined;
    secret: string | undefined;
    adminUserId: string | undefined;
    query: Query;
    user: { sub?: string; email?: string } | null;
    createToken: (email: string) => Promise<string>;
    now: number;
}): Promise<string> {
    const { vercelEnv, secret, adminUserId, query, user, createToken, now } = options;
    if (vercelEnv !== 'production' || !secret) {
        throw createError({ statusCode: 404, statusMessage: 'Not found' });
    }

    const handoff = {
        host: String(query.host),
        redirect: String(query.redirect),
        timestamp: String(query.timestamp),
    };
    const age = Math.abs(now - Number(handoff.timestamp));
    const isSigned = isSameSignature(signHandoff(secret, handoff), query.signature);
    const isFresh = age <= HANDOFF_TTL_MS;
    if (!isSigned || !isFresh || !PREVIEW_HOST.test(handoff.host)) {
        throw createError({ statusCode: 403, statusMessage: 'Invalid preview login request' });
    }

    const redirect = safeRedirectPath(handoff.redirect);
    if (!adminUserId || user?.sub !== adminUserId || !user.email) {
        return `https://${handoff.host}${loginFormPath(redirect)}`;
    }

    const params = new URLSearchParams({ token_hash: await createToken(user.email), redirect });
    return `https://${handoff.host}/preview-login/callback?${params}`;
}

/** Step 3: the preview swaps the one-time token for a session, and returns the page to open. */
export async function completePreviewLogin(options: {
    vercelEnv: string | undefined;
    secret: string | undefined;
    query: Query;
    verifyToken: (tokenHash: string) => Promise<boolean>;
}): Promise<string> {
    const { vercelEnv, secret, query, verifyToken } = options;
    if (vercelEnv !== 'preview' || !secret) {
        throw createError({ statusCode: 404, statusMessage: 'Not found' });
    }

    const redirect = safeRedirectPath(query.redirect);
    const tokenHash = query.token_hash;
    if (typeof tokenHash !== 'string' || !tokenHash) return loginFormPath(redirect);
    return (await verifyToken(tokenHash)) ? redirect : loginFormPath(redirect);
}
