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
} from '../../server/utils/mcpTokens';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const USER_ID = 'user-1';

interface TokenRow {
    id: number;
    user_id: string;
    expires_at: string | null;
    revoked_at: string | null;
}

function makeDeps(
    row: TokenRow | null,
    opts: { email?: string | null; sessionUserId?: string; expiresAt?: number } = {},
) {
    const update = vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
    }));
    const maybeSingle = vi.fn(() => Promise.resolve({ data: row, error: null }));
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
        Promise.resolve({ data: { properties: { hashed_token: 'hashed' } }, error: null }),
    );
    let minted = 0;
    const verifyOtp = vi.fn(() => {
        minted += 1;
        return Promise.resolve({
            data: {
                session: {
                    access_token: `jwt-${minted}`,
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

    it('identifies personal access tokens by prefix', () => {
        expect(isMcpToken('tkp_abc')).toBe(true);
        expect(isMcpToken('eyJhbGciOi.jwt')).toBe(false);
        expect(isMcpToken(undefined)).toBe(false);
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
        const result = await exchangeMcpToken('tkp_valid', deps);

        expect(result).toEqual({ userId: USER_ID, accessToken: 'jwt-1' });
        expect(spies.eq).toHaveBeenCalledWith('token_hash', hashMcpToken('tkp_valid'));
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
        expect(await exchangeMcpToken('tkp_unknown', deps)).toBeNull();
        expect(spies.verifyOtp).not.toHaveBeenCalled();
    });

    it('rejects revoked tokens', async () => {
        const { deps } = makeDeps({ ...activeRow, revoked_at: '2026-12-01T00:00:00Z' });
        expect(await exchangeMcpToken('tkp_revoked', deps)).toBeNull();
    });

    it('rejects expired tokens', async () => {
        const { deps } = makeDeps({ ...activeRow, expires_at: '2026-12-05T11:59:59Z' });
        expect(await exchangeMcpToken('tkp_expired', deps)).toBeNull();
    });

    it('accepts tokens that expire in the future', async () => {
        const { deps } = makeDeps({ ...activeRow, expires_at: '2027-01-01T00:00:00Z' });
        expect(await exchangeMcpToken('tkp_future', deps)).not.toBeNull();
    });

    it('rejects a minted session that belongs to a different user', async () => {
        const { deps } = makeDeps(activeRow, { sessionUserId: 'someone-else' });
        expect(await exchangeMcpToken('tkp_mismatch', deps)).toBeNull();
    });

    it('rejects when the owner has no email', async () => {
        const { deps } = makeDeps(activeRow, { email: null });
        expect(await exchangeMcpToken('tkp_noemail', deps)).toBeNull();
    });

    it('reuses a cached session but still checks the token row each call', async () => {
        const { deps, spies } = makeDeps(activeRow);
        await exchangeMcpToken('tkp_cached', deps);
        const second = await exchangeMcpToken('tkp_cached', deps);

        expect(second?.accessToken).toBe('jwt-1');
        expect(spies.verifyOtp).toHaveBeenCalledTimes(1);
        expect(spies.eq).toHaveBeenCalledTimes(2);
    });

    it('mints a new session when the cached one is about to expire', async () => {
        const { deps, spies } = makeDeps(activeRow, { expiresAt: NOW + 30_000 });
        await exchangeMcpToken('tkp_expiring', deps);
        const second = await exchangeMcpToken('tkp_expiring', deps);

        expect(second?.accessToken).toBe('jwt-2');
        expect(spies.verifyOtp).toHaveBeenCalledTimes(2);
    });

    it('stops working immediately after revocation even with a cached session', async () => {
        const valid = makeDeps(activeRow);
        expect(await exchangeMcpToken('tkp_revoke_me', valid.deps)).not.toBeNull();

        const revoked = makeDeps({ ...activeRow, revoked_at: '2026-12-05T12:00:00Z' });
        expect(await exchangeMcpToken('tkp_revoke_me', revoked.deps)).toBeNull();
    });
});
