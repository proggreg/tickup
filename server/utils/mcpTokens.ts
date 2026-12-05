import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const MCP_TOKEN_PREFIX = 'tkp_';

/** 32 random bytes, base64url-encoded without padding, is always 43 characters. */
const MCP_TOKEN_PATTERN = /^tkp_[A-Za-z0-9_-]{43}$/;

/** Refresh a cached session this many ms before its JWT expires. */
const EXPIRY_MARGIN_MS = 60_000;

/** Only write last_used_at when the stored value is older than this. */
const LAST_USED_THROTTLE_MS = 5 * 60_000;

export interface GeneratedMcpToken {
    token: string;
    hash: string;
    prefix: string;
}

/** True only for well-formed personal access tokens; checked before any I/O. */
export function isMcpToken(token: string | undefined | null): token is string {
    return typeof token === 'string' && MCP_TOKEN_PATTERN.test(token);
}

/** True for anything that claims to be a personal access token, well-formed or not. */
export function looksLikeMcpToken(token: string | undefined | null): token is string {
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

/**
 * The token may be valid but it could not be checked or exchanged right now
 * (database or auth outage). Callers should answer 503, not 401.
 */
export class McpTokenUnavailableError extends Error {
    constructor(message: string, options?: { cause?: unknown }) {
        super(message, options);
        this.name = 'McpTokenUnavailableError';
    }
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

interface TokenRow {
    id: number;
    user_id: string;
    expires_at: string | null;
    revoked_at: string | null;
    last_used_at: string | null;
}

const sessionCache = new Map<string, CachedSession>();
/** One in-flight mint per user: GoTrue keeps a single pending magic link per user. */
const inflightMints = new Map<string, Promise<CachedSession>>();

export function clearMcpTokenCache() {
    sessionCache.clear();
    inflightMints.clear();
}

/**
 * Exchange a personal access token for a short-lived Supabase access token for
 * its owner. The result is an ordinary user JWT, so every downstream API route
 * and RLS policy treats the request exactly like an OAuth sign-in.
 *
 * Returns null when the token is malformed, unknown, revoked or expired.
 * Throws McpTokenUnavailableError when it cannot be checked or exchanged.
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

    const { data, error } = await deps.admin
        .from('mcp_tokens')
        .select('id, user_id, expires_at, revoked_at, last_used_at')
        .eq('token_hash', hash)
        .maybeSingle();

    if (error) {
        throw new McpTokenUnavailableError('Token lookup failed', { cause: error });
    }
    const row = data as TokenRow | null;
    if (!row) return null;
    if (row.revoked_at || (row.expires_at && new Date(row.expires_at).getTime() <= now())) {
        sessionCache.delete(hash);
        return null;
    }

    await touchLastUsed(row, deps, now);

    const cached = sessionCache.get(hash);
    if (cached && cached.userId === row.user_id && cached.expiresAt - EXPIRY_MARGIN_MS > now()) {
        return { userId: cached.userId, accessToken: cached.accessToken };
    }

    const session = await mintOnce(row.user_id, deps);
    sessionCache.set(hash, session);
    return { userId: session.userId, accessToken: session.accessToken };
}

async function touchLastUsed(row: TokenRow, deps: ExchangeDeps, now: () => number) {
    const last = row.last_used_at ? new Date(row.last_used_at).getTime() : 0;
    if (now() - last < LAST_USED_THROTTLE_MS) return;

    const { error } = await deps.admin
        .from('mcp_tokens')
        .update({ last_used_at: new Date(now()).toISOString() })
        .eq('id', row.id);
    // Usage tracking must never block authentication.
    if (error) console.error('[mcp-tokens] failed to update last_used_at', error.message);
}

function mintOnce(userId: string, deps: ExchangeDeps): Promise<CachedSession> {
    let pending = inflightMints.get(userId);
    if (!pending) {
        pending = mintSession(userId, deps).finally(() => inflightMints.delete(userId));
        inflightMints.set(userId, pending);
    }
    return pending;
}

async function mintSession(userId: string, deps: ExchangeDeps): Promise<CachedSession> {
    const fail = (step: string, cause?: unknown): never => {
        console.error(`[mcp-tokens] session mint failed at ${step}`, cause);
        throw new McpTokenUnavailableError(`Session mint failed at ${step}`, { cause });
    };

    const { data: userData, error: userError } = await deps.admin.auth.admin.getUserById(userId);
    const email = userData?.user?.email;
    if (userError || !email) return fail('getUserById', userError);

    // generateLink does not send an email; it returns the hashed token directly.
    const { data: link, error: linkError } = await deps.admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) return fail('generateLink', linkError);

    const { data: verified, error: verifyError } = await deps.anon.auth.verifyOtp({
        type: 'email',
        token_hash: tokenHash,
    });
    const session = verified?.session;
    if (verifyError || !session) return fail('verifyOtp', verifyError);
    if (session.user.id !== userId) return fail('verifyOtp user mismatch');

    const expiresAt = session.expires_at
        ? session.expires_at * 1000
        : (deps.now ?? Date.now)() + session.expires_in * 1000;

    return { userId, accessToken: session.access_token, expiresAt };
}
