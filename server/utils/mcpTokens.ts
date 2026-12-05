import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const MCP_TOKEN_PREFIX = 'tkp_';

/** Refresh a cached session this many ms before its JWT expires. */
const EXPIRY_MARGIN_MS = 60_000;

export interface GeneratedMcpToken {
    token: string;
    hash: string;
    prefix: string;
}

export function isMcpToken(token: string | undefined | null): token is string {
    return typeof token === 'string' && token.startsWith(MCP_TOKEN_PREFIX);
}

export function hashMcpToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}

export function generateMcpToken(): GeneratedMcpToken {
    const token = `${MCP_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    return {
        token,
        hash: hashMcpToken(token),
        prefix: token.slice(0, MCP_TOKEN_PREFIX.length + 8),
    };
}

/** Pull the bearer token out of an Authorization header value. */
export function bearerFromHeader(header: string | undefined | null): string | undefined {
    if (!header || !header.toLowerCase().startsWith('bearer ')) return undefined;
    const token = header.slice(7).trim();
    return token || undefined;
}

export interface McpTokenSession {
    userId: string;
    accessToken: string;
}

export interface ExchangeDeps {
    /** Service-role client: reads mcp_tokens (bypassing RLS) and uses the auth admin API. */
    admin: SupabaseClient;
    /** Anon-key client used to verify the generated sign-in link. */
    anon: SupabaseClient;
    now?: () => number;
}

interface CachedSession extends McpTokenSession {
    expiresAt: number;
}

const sessionCache = new Map<string, CachedSession>();

export function clearMcpTokenCache() {
    sessionCache.clear();
}

/**
 * Exchange a personal access token for a short-lived Supabase access token for
 * its owner. The result is an ordinary user JWT, so every downstream API route
 * and RLS policy treats the request exactly like an OAuth sign-in.
 *
 * The token row is re-checked on every call so revocation takes effect
 * immediately; only the minted session is cached.
 */
export async function exchangeMcpToken(
    token: string,
    deps: ExchangeDeps,
): Promise<McpTokenSession | null> {
    if (!isMcpToken(token)) return null;
    const now = deps.now ?? Date.now;
    const hash = hashMcpToken(token);

    const { data: row, error } = await deps.admin
        .from('mcp_tokens')
        .select('id, user_id, expires_at, revoked_at')
        .eq('token_hash', hash)
        .maybeSingle();

    if (error || !row) return null;
    if (row.revoked_at) {
        sessionCache.delete(hash);
        return null;
    }
    if (row.expires_at && new Date(row.expires_at).getTime() <= now()) {
        sessionCache.delete(hash);
        return null;
    }

    void deps.admin
        .from('mcp_tokens')
        .update({ last_used_at: new Date(now()).toISOString() })
        .eq('id', row.id)
        .then(
            () => undefined,
            () => undefined,
        );

    const cached = sessionCache.get(hash);
    if (cached && cached.userId === row.user_id && cached.expiresAt - EXPIRY_MARGIN_MS > now()) {
        return { userId: cached.userId, accessToken: cached.accessToken };
    }

    const session = await mintSession(row.user_id as string, deps);
    if (!session) return null;

    sessionCache.set(hash, session);
    return { userId: session.userId, accessToken: session.accessToken };
}

async function mintSession(userId: string, deps: ExchangeDeps): Promise<CachedSession | null> {
    const { data: userData, error: userError } = await deps.admin.auth.admin.getUserById(userId);
    const email = userData?.user?.email;
    if (userError || !email) return null;

    // generateLink does not send an email; it returns the hashed token directly.
    const { data: link, error: linkError } = await deps.admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) return null;

    const { data: verified, error: verifyError } = await deps.anon.auth.verifyOtp({
        type: 'email',
        token_hash: tokenHash,
    });
    const session = verified?.session;
    if (verifyError || !session || session.user.id !== userId) return null;

    const expiresAt = session.expires_at
        ? session.expires_at * 1000
        : (deps.now ?? Date.now)() + session.expires_in * 1000;

    return { userId, accessToken: session.access_token, expiresAt };
}
