import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
    MCP_TOKEN_PREFIX,
    bearerFromHeader,
    clearMcpTokenCache,
    exchangeMcpToken,
    generateMcpToken,
    hashMcpToken,
    isMcpToken,
    looksLikeMcpToken,
    McpTokenUnavailableError,
} from '../../server/utils/mcpTokens';

/** A well-formed token (tkp_ + 43 base64url chars) derived from a readable label. */
function tok(label: string) {
    return `tkp_${label.replace(/[^A-Za-z0-9_-]/g, '').padEnd(43, 'x').slice(0, 43)}`;
}

const NOW = Date.parse('2026-12-05T12:00:00Z');
const USER_ID = 'user-1';

interface TokenRow {
    id: number;
    user_id: string;
    expires_at: string | null;
    revoked_at: string | null;
    last_used_at?: string | null;
}

function makeDeps(
    row: TokenRow | null,
    opts: {
        email?: string | null;
        sessionUserId?: string;
        expiresAt?: number;
        lookupError?: boolean;
        linkError?: boolean;
    } = {},
) {
    const update = vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
    }));
    const maybeSingle = vi.fn(() =>
        Promise.resolve(
            opts.lookupError
                ? { data: null, error: { message: 'connection refused' } }
                : { data: row, error: null },
        ),
    );
    const eq = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select, update }));

    const getUserById = vi.fn(() =>
        Promise.resolve({
            data: { user: opts.email === null ? null : { email: opts.email ?? 'a@b.c' } },
            error: null,
        }),
    );
    const generateLink = vi.fn(() =>
        Promise.resolve(
            opts.linkError
                ? { data: null, error: { message: 'auth down' } }
                : { data: { properties: { hashed_token: 'hashed' } }, error: null },
        ),
    );
    let minted = 0;
    const verifyOtp = vi.fn(async () => {
        minted += 1;
        const n = minted;
        // Yield so concurrent callers overlap while a mint is in flight.
        await new Promise(r => setTimeout(r, 5));
        return Promise.resolve({
            data: {
                session: {
                    access_token: `jwt-${n}`,
                    expires_at: (opts.expiresAt ?? NOW + 3_600_000) / 1000,
                    expires_in: 3600,
                    user: { id: opts.sessionUserId ?? USER_ID },
                },
            },
            error: null,
        });
    });

    const admin = { from, auth: { admin: { getUserById, generateLink } } };
    const anon = { auth: { verifyOtp } };
    return {
        deps: {
            admin: admin as unknown as SupabaseClient,
            anon: anon as unknown as SupabaseClient,
            now: () => NOW,
        },
        spies: { from, eq, update, getUserById, generateLink, verifyOtp },
    };
}

const activeRow: TokenRow = { id: 7, user_id: USER_ID, expires_at: null, revoked_at: null };

describe('mcp token helpers', () => {
    it('generates prefixed tokens whose hash matches and never equals the token', () => {
        const { token, hash, prefix } = generateMcpToken();
        expect(token.startsWith(MCP_TOKEN_PREFIX)).toBe(true);
        expect(token.length).toBeGreaterThan(40);
        expect(hash).toBe(hashMcpToken(token));
        expect(hash).not.toContain(token);
        expect(token.startsWith(prefix)).toBe(true);
        expect(prefix).toHaveLength(MCP_TOKEN_PREFIX.length + 8);
    });

    it('generates unique tokens', () => {
        expect(generateMcpToken().token).not.toBe(generateMcpToken().token);
    });

    it('accepts only well-formed personal access tokens', () => {
        expect(isMcpToken(generateMcpToken().token)).toBe(true);
        expect(isMcpToken(tok('abc'))).toBe(true);
        expect(isMcpToken('tkp_abc')).toBe(false);
        expect(isMcpToken(`${tok('abc')}x`)).toBe(false);
        expect(isMcpToken('tkp_' + '!'.repeat(43))).toBe(false);
        expect(isMcpToken('eyJhbGciOi.jwt')).toBe(false);
        expect(isMcpToken(undefined)).toBe(false);
    });

    it('recognises anything with the tkp_ prefix as a token attempt', () => {
        expect(looksLikeMcpToken('tkp_abc')).toBe(true);
        expect(looksLikeMcpToken('eyJ.jwt')).toBe(false);
    });

    it('extracts bearer tokens case-insensitively', () => {
        expect(bearerFromHeader('Bearer tkp_x')).toBe('tkp_x');
        expect(bearerFromHeader('bearer   tkp_x ')).toBe('tkp_x');
        expect(bearerFromHeader('Basic abc')).toBeUndefined();
        expect(bearerFromHeader('Bearer ')).toBeUndefined();
        expect(bearerFromHeader(undefined)).toBeUndefined();
    });
});

describe('exchangeMcpToken', () => {
    beforeEach(() => clearMcpTokenCache());

    it('exchanges a valid token for a session for its owner', async () => {
        const { deps, spies } = makeDeps(activeRow);
        const result = await exchangeMcpToken(tok('valid'), deps);

        expect(result).toEqual({ userId: USER_ID, accessToken: 'jwt-1' });
        expect(spies.eq).toHaveBeenCalledWith('token_hash', hashMcpToken(tok('valid')));
        expect(spies.generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'a@b.c' });
        expect(spies.update).toHaveBeenCalledWith({ last_used_at: new Date(NOW).toISOString() });
    });

    it('rejects tokens without the tkp_ prefix without touching the database', async () => {
        const { deps, spies } = makeDeps(activeRow);
        expect(await exchangeMcpToken('eyJ.some.jwt', deps)).toBeNull();
        expect(spies.from).not.toHaveBeenCalled();
    });

    it('rejects unknown tokens', async () => {
        const { deps, spies } = makeDeps(null);
        expect(await exchangeMcpToken(tok('unknown'), deps)).toBeNull();
        expect(spies.verifyOtp).not.toHaveBeenCalled();
    });

    it('rejects revoked tokens', async () => {
        const { deps } = makeDeps({ ...activeRow, revoked_at: '2026-12-01T00:00:00Z' });
        expect(await exchangeMcpToken(tok('revoked'), deps)).toBeNull();
    });

    it('rejects expired tokens', async () => {
        const { deps } = makeDeps({ ...activeRow, expires_at: '2026-12-05T11:59:59Z' });
        expect(await exchangeMcpToken(tok('expired'), deps)).toBeNull();
    });

    it('accepts tokens that expire in the future', async () => {
        const { deps } = makeDeps({ ...activeRow, expires_at: '2027-01-01T00:00:00Z' });
        expect(await exchangeMcpToken(tok('future'), deps)).not.toBeNull();
    });

    it('never returns a minted session that belongs to a different user', async () => {
        const { deps } = makeDeps(activeRow, { sessionUserId: 'someone-else' });
        await expect(exchangeMcpToken(tok('mismatch'), deps)).rejects.toBeInstanceOf(
            McpTokenUnavailableError,
        );
    });

    it('fails without a session when the owner has no email', async () => {
        const { deps } = makeDeps(activeRow, { email: null });
        await expect(exchangeMcpToken(tok('noemail'), deps)).rejects.toBeInstanceOf(
            McpTokenUnavailableError,
        );
    });

    it('reuses a cached session but still checks the token row each call', async () => {
        const { deps, spies } = makeDeps(activeRow);
        await exchangeMcpToken(tok('cached'), deps);
        const second = await exchangeMcpToken(tok('cached'), deps);

        expect(second?.accessToken).toBe('jwt-1');
        expect(spies.verifyOtp).toHaveBeenCalledTimes(1);
        expect(spies.eq).toHaveBeenCalledTimes(2);
    });

    it('mints a new session when the cached one is about to expire', async () => {
        const { deps, spies } = makeDeps(activeRow, { expiresAt: NOW + 30_000 });
        await exchangeMcpToken(tok('expiring'), deps);
        const second = await exchangeMcpToken(tok('expiring'), deps);

        expect(second?.accessToken).toBe('jwt-2');
        expect(spies.verifyOtp).toHaveBeenCalledTimes(2);
    });

    it('stops working immediately after revocation even with a cached session', async () => {
        const valid = makeDeps(activeRow);
        expect(await exchangeMcpToken(tok('revoke_me'), valid.deps)).not.toBeNull();

        const revoked = makeDeps({ ...activeRow, revoked_at: '2026-12-05T12:00:00Z' });
        expect(await exchangeMcpToken(tok('revoke_me'), revoked.deps)).toBeNull();
    });
    it('rejects malformed tkp_ tokens without touching the database', async () => {
        const { deps, spies } = makeDeps(activeRow);
        expect(await exchangeMcpToken('tkp_short', deps)).toBeNull();
        expect(spies.from).not.toHaveBeenCalled();
    });

    it('throws McpTokenUnavailableError (not null) when the lookup fails', async () => {
        const { deps } = makeDeps(activeRow, { lookupError: true });
        await expect(exchangeMcpToken(tok('dberror'), deps)).rejects.toBeInstanceOf(
            McpTokenUnavailableError,
        );
    });

    it('throws McpTokenUnavailableError when minting a session fails', async () => {
        const { deps } = makeDeps(activeRow, { linkError: true });
        await expect(exchangeMcpToken(tok('linkerror'), deps)).rejects.toBeInstanceOf(
            McpTokenUnavailableError,
        );
    });

    it('mints one session for concurrent requests', async () => {
        const { deps, spies } = makeDeps(activeRow);
        const results = await Promise.all(
            Array.from({ length: 5 }, () => exchangeMcpToken(tok('concurrent'), deps)),
        );

        expect(spies.generateLink).toHaveBeenCalledTimes(1);
        expect(spies.verifyOtp).toHaveBeenCalledTimes(1);
        expect(new Set(results.map(r => r?.accessToken))).toEqual(new Set(['jwt-1']));
    });

    it('shares one in-flight mint across two tokens of the same user', async () => {
        const { deps, spies } = makeDeps(activeRow);
        const [a, b] = await Promise.all([
            exchangeMcpToken(tok('first'), deps),
            exchangeMcpToken(tok('second'), deps),
        ]);

        expect(spies.generateLink).toHaveBeenCalledTimes(1);
        expect(a?.accessToken).toBe(b?.accessToken);
    });

    it('retries minting after a failed attempt', async () => {
        const failing = makeDeps(activeRow, { linkError: true });
        await expect(exchangeMcpToken(tok('retry'), failing.deps)).rejects.toThrow();

        const working = makeDeps(activeRow);
        expect(await exchangeMcpToken(tok('retry'), working.deps)).not.toBeNull();
    });

    it('skips the last_used_at write when it was updated recently', async () => {
        const recent = new Date(NOW - 60_000).toISOString();
        const { deps, spies } = makeDeps({ ...activeRow, last_used_at: recent });
        await exchangeMcpToken(tok('recent'), deps);
        expect(spies.update).not.toHaveBeenCalled();
    });

    it('writes last_used_at when it is stale', async () => {
        const stale = new Date(NOW - 10 * 60_000).toISOString();
        const { deps, spies } = makeDeps({ ...activeRow, last_used_at: stale });
        await exchangeMcpToken(tok('stale'), deps);
        expect(spies.update).toHaveBeenCalledTimes(1);
    });
});
