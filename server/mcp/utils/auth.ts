import type { H3Event } from 'h3';
import { getHeader } from 'h3';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
    serverSupabaseClient,
    serverSupabaseServiceRole,
    serverSupabaseUser,
} from '#supabase/server';
import {
    bearerFromHeader,
    exchangeMcpToken,
    looksLikeMcpToken,
    McpTokenUnavailableError,
    type McpTokenSession,
} from '../../utils/mcpTokens';

function publicSupabaseConfig(event: H3Event) {
    return useRuntimeConfig(event).public.supabase as { url: string; key: string };
}

/**
 * Resolve a personal access token (tkp_…) on the request into a Supabase
 * session for its owner. Memoised on the event so the exchange runs once per request.
 * Returns null for an invalid token; throws McpTokenUnavailableError on outages.
 */
export async function resolveMcpTokenSession(
    event: H3Event,
    token: string,
): Promise<McpTokenSession | null> {
    const memo = event.context.mcpTokenSession as McpTokenSession | null | undefined;
    if (memo !== undefined) return memo;

    const { url, key } = publicSupabaseConfig(event);
    const session = await exchangeMcpToken(token, {
        admin: await serverSupabaseServiceRole(event),
        anon: createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false },
        }),
    });
    event.context.mcpTokenSession = session;
    return session;
}

export async function mcpUserId(event: H3Event): Promise<string> {
    const fromBearer = event.context.user?.id as string | undefined;
    if (fromBearer) return fromBearer;

    const claims = await serverSupabaseUser(event);
    if (claims?.sub) return claims.sub as string;

    throw createError({ statusCode: 401, statusMessage: 'Not signed in' });
}

export async function mcpSupabaseClient(event: H3Event): Promise<SupabaseClient> {
    let bearer
        = (event.context.bearerToken as string | undefined)
            ?? bearerFromHeader(getHeader(event, 'authorization'));

    if (!bearer) return serverSupabaseClient(event);

    if (looksLikeMcpToken(bearer)) {
        let session: McpTokenSession | null;
        try {
            session = await resolveMcpTokenSession(event, bearer);
        }
        catch (err) {
            if (err instanceof McpTokenUnavailableError) {
                throw createError({ statusCode: 503, statusMessage: 'Token service unavailable' });
            }
            throw err;
        }
        if (!session) {
            throw createError({ statusCode: 401, statusMessage: 'Invalid access token' });
        }
        bearer = session.accessToken;
    }

    const { url, key } = publicSupabaseConfig(event);
    return createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
}
