import { parseCookies, getHeader, getRequestURL } from 'h3';
import { verifySupabaseAccessToken } from '../utils/oauth';
import { bearerFromHeader, looksLikeMcpToken, McpTokenUnavailableError } from '../utils/mcpTokens';
import { resolveMcpTokenSession } from './utils/auth';

export default defineMcpHandler({
    middleware: async (event) => {
        const cookies = parseCookies(event);
        const hasSupabaseSession = Object.keys(cookies).some(
            k => k.startsWith('sb-') && k.endsWith('-auth-token'),
        );
        if (hasSupabaseSession) {
            event.context.hasSession = true;
            return;
        }

        const token = bearerFromHeader(getHeader(event, 'authorization'));
        if (looksLikeMcpToken(token)) {
            let session;
            try {
                session = await resolveMcpTokenSession(event, token);
            }
            catch (err) {
                if (!(err instanceof McpTokenUnavailableError)) throw err;
                return new Response(JSON.stringify({ error: 'temporarily_unavailable' }), {
                    status: 503,
                    headers: {
                        'Content-Type': 'application/json',
                        'Cache-Control': 'no-store',
                        'Retry-After': '5',
                    },
                });
            }
            if (session) {
                event.context.hasSession = true;
                event.context.user = { id: session.userId };
                event.context.bearerToken = session.accessToken;
                return;
            }
        }
        else if (token) {
            const supabaseUrl = useRuntimeConfig(event).public.supabaseUrl as string | undefined;
            if (supabaseUrl) {
                const claims = await verifySupabaseAccessToken(token, { supabaseUrl });
                if (claims) {
                    event.context.hasSession = true;
                    event.context.user = { id: claims.sub };
                    event.context.oauthClientId = claims.client_id;
                    event.context.bearerToken = token;
                    return;
                }
            }
        }

        const origin = getRequestURL(event).origin;
        return new Response(JSON.stringify({ error: 'unauthorized' }), {
            status: 401,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'WWW-Authenticate': `Bearer realm="mcp", resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
            },
        });
    },
});
