import { serverSupabaseClient } from '#supabase/server';
import { completePreviewLogin } from '../../utils/previewLogin';

export default defineEventHandler(async (event) => {
    const config = useRuntimeConfig(event);
    setHeader(event, 'Cache-Control', 'no-store');

    const location = await completePreviewLogin({
        vercelEnv: config.public.VERCEL_ENV,
        secret: config.private.previewLogin.secret,
        query: getQuery(event),
        verifyToken: async (tokenHash) => {
            // Sets the session cookies on this response.
            const supabase = await serverSupabaseClient(event);
            const { error } = await supabase.auth.verifyOtp({
                token_hash: tokenHash,
                type: 'email',
            });
            if (error) console.error('Preview login failed:', error.message);
            return !error;
        },
    });
    return sendRedirect(event, location);
});
