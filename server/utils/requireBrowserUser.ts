import type { H3Event } from 'h3';
import { getHeader } from 'h3';
import { serverSupabaseUser } from '#supabase/server';

/**
 * Authenticate a request that must come from a signed-in browser session.
 * Requests carrying an Authorization header (OAuth or personal access tokens,
 * including JWTs forwarded by MCP tools) are refused, so a leaked token can
 * never be used to mint or revoke other tokens.
 */
export async function requireBrowserUser(event: H3Event) {
    if (getHeader(event, 'authorization')) {
        throw createError({
            statusCode: 403,
            message: 'Token management requires a browser session',
        });
    }
    const user = await serverSupabaseUser(event);
    if (!user?.sub) {
        throw createError({ statusCode: 401, message: 'Unauthorized' });
    }
    return user;
}
