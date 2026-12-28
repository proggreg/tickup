import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server';
import { issuePreviewLogin } from '../../utils/previewLogin';

export default defineEventHandler(async (event) => {
    const config = useRuntimeConfig(event);
    setHeader(event, 'Cache-Control', 'no-store');

    const location = await issuePreviewLogin({
        vercelEnv: config.public.VERCEL_ENV,
        secret: config.private.previewLogin.secret,
        adminUserId: config.private.previewLogin.adminUserId,
        query: getQuery(event),
        // Throws when signed out, which here only means "not the admin".
        user: await serverSupabaseUser(event).catch(() => null),
        createToken: async (email) => {
            // Creates the token only; no email is sent.
            const { data, error } = await serverSupabaseServiceRole(event).auth.admin.generateLink({
                type: 'magiclink',
                email,
            });
            if (error) {
                throw createError({ statusCode: 502, statusMessage: 'Could not create login' });
            }
            return data.properties.hashed_token;
        },
        now: Date.now(),
    });
    return sendRedirect(event, location);
});
