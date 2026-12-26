import { describe, expect, it, vi } from 'vitest';
import {
    HANDOFF_TTL_MS,
    completePreviewLogin,
    createHandoffUrl,
    issuePreviewLogin,
    previewLoginRedirect,
    safeRedirectPath,
} from '../../../server/utils/previewLogin';

const SECRET = 'test-preview-login-secret';
const HOST = 'tickup-git-some-branch-greg-fields-projects.vercel.app';
const ADMIN = { sub: 'admin-id', email: 'admin@example.com' };
const NOW = 1_800_000_000_000;

function handoffQuery(options: { host?: string; redirect?: string; secret?: string } = {}) {
    const url = createHandoffUrl({
        secret: options.secret ?? SECRET,
        host: options.host ?? HOST,
        redirect: options.redirect ?? '/',
        now: NOW,
    });
    return Object.fromEntries(new URL(url).searchParams);
}

function issue(overrides: Partial<Parameters<typeof issuePreviewLogin>[0]> = {}) {
    const createToken = vi.fn(async () => 'one-time-token');
    const result = issuePreviewLogin({
        vercelEnv: 'production',
        secret: SECRET,
        adminUserId: ADMIN.sub,
        query: handoffQuery(),
        user: ADMIN,
        createToken,
        now: NOW,
        ...overrides,
    });
    return { result, createToken };
}

describe('safeRedirectPath', () => {
    it('keeps paths on this site', () => {
        expect(safeRedirectPath('/list/2?view=board')).toBe('/list/2?view=board');
    });

    it.each([
        'https://evil.com',
        '//evil.com',
        '/\\evil.com',
        '/\t/evil.com',
        'evil',
        '',
        undefined,
        ['/a'],
    ])('falls back to / for %j', (value) => {
        expect(safeRedirectPath(value)).toBe('/');
    });
});

describe('previewLoginRedirect (preview: GET /login)', () => {
    const base = {
        vercelEnv: 'preview',
        secret: SECRET,
        method: 'GET',
        path: '/login',
        host: HOST,
        now: NOW,
    };

    it('sends the visitor to production with a signed request', () => {
        const url = new URL(previewLoginRedirect({ ...base, path: '/login?redirect=/list/2' })!);
        expect(url.origin + url.pathname).toBe(
            'https://tickup.gregfield.dev/preview-login/authorize',
        );
        expect(url.searchParams.get('host')).toBe(HOST);
        expect(url.searchParams.get('redirect')).toBe('/list/2');
        expect(url.href).not.toContain(SECRET);
    });

    it.each([
        ['in production', { vercelEnv: 'production' }],
        ['in local development', { vercelEnv: undefined }],
        ['without a secret', { secret: undefined }],
        ['after a declined attempt', { path: '/login?auto=0' }],
        ['on other pages', { path: '/lists' }],
        ['for other methods', { method: 'POST' }],
        ['on hosts outside vercel.app', { host: 'example.com' }],
    ])('does nothing %s', (_name, override) => {
        expect(previewLoginRedirect({ ...base, ...override })).toBeNull();
    });
});

describe('issuePreviewLogin (production: /preview-login/authorize)', () => {
    it('sends the admin back to the preview with a one-time token', async () => {
        const { result, createToken } = issue({ query: handoffQuery({ redirect: '/list/2' }) });
        const url = new URL(await result);
        expect(url.origin + url.pathname).toBe(`https://${HOST}/preview-login/callback`);
        expect(url.searchParams.get('token_hash')).toBe('one-time-token');
        expect(url.searchParams.get('redirect')).toBe('/list/2');
        expect(createToken).toHaveBeenCalledWith(ADMIN.email);
    });

    it.each([
        ['signed out visitors', null],
        ['other accounts', { sub: 'someone-else', email: 'other@example.com' }],
    ])('never creates a token for %s', async (_name, user) => {
        const { result, createToken } = issue({ user });
        expect(await result).toBe(`https://${HOST}/login?auto=0&redirect=%2F`);
        expect(createToken).not.toHaveBeenCalled();
    });

    it('never creates a token when no admin is configured', async () => {
        const { result, createToken } = issue({ adminUserId: undefined });
        expect(await result).toContain('/login?auto=0');
        expect(createToken).not.toHaveBeenCalled();
    });

    it.each([
        ['a changed host', { query: { ...handoffQuery(), host: 'evil.vercel.app' } }],
        ['a changed redirect', { query: { ...handoffQuery(), redirect: '/other' } }],
        ['another secret', { query: handoffQuery({ secret: 'wrong' }) }],
        ['a missing signature', { query: { ...handoffQuery(), signature: undefined } }],
        ['a signed host outside vercel.app', { query: handoffQuery({ host: 'evil.com' }) }],
        ['a host hiding another host', { query: handoffQuery({ host: 'evil.com/.vercel.app' }) }],
        ['an expired request', { now: NOW + HANDOFF_TTL_MS + 1 }],
        ['a request from the future', { now: NOW - HANDOFF_TTL_MS - 1 }],
    ])('rejects %s', async (_name, override) => {
        const { result, createToken } = issue(override);
        await expect(result).rejects.toMatchObject({ statusCode: 403 });
        expect(createToken).not.toHaveBeenCalled();
    });

    it.each([
        ['outside production', { vercelEnv: 'preview' }],
        ['without a secret', { secret: undefined }],
    ])('does not exist %s', async (_name, override) => {
        await expect(issue(override).result).rejects.toMatchObject({ statusCode: 404 });
    });
});

describe('completePreviewLogin (preview: /preview-login/callback)', () => {
    const base = {
        vercelEnv: 'preview',
        secret: SECRET,
        query: { token_hash: 'one-time-token', redirect: '/list/2' },
    };

    it('signs in and goes to the requested page', async () => {
        const verifyToken = vi.fn(async () => true);
        expect(await completePreviewLogin({ ...base, verifyToken })).toBe('/list/2');
        expect(verifyToken).toHaveBeenCalledWith('one-time-token');
    });

    it('shows the login form when the token is rejected, without looping', async () => {
        const verifyToken = async () => false;
        expect(await completePreviewLogin({ ...base, verifyToken })).toBe(
            '/login?auto=0&redirect=%2Flist%2F2',
        );
    });

    it('shows the login form when the token is missing', async () => {
        const verifyToken = vi.fn(async () => true);
        const result = await completePreviewLogin({ ...base, query: {}, verifyToken });
        expect(result).toBe('/login?auto=0&redirect=%2F');
        expect(verifyToken).not.toHaveBeenCalled();
    });

    it('does not exist in production', async () => {
        const verifyToken = vi.fn(async () => true);
        await expect(
            completePreviewLogin({ ...base, vercelEnv: 'production', verifyToken }),
        ).rejects.toMatchObject({ statusCode: 404 });
        expect(verifyToken).not.toHaveBeenCalled();
    });
});
