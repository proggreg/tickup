import { serverSupabaseServiceRole } from '#supabase/server';
import type { Database } from '~/types/database.types';
import { requireBrowserUser } from '../../../utils/requireBrowserUser';

export default defineEventHandler(async (event) => {
    const user = await requireBrowserUser(event);

    const id = Number(getRouterParam(event, 'id'));
    if (!Number.isInteger(id) || id < 1) {
        throw createError({ statusCode: 400, message: 'Invalid token id' });
    }

    // Writes use the service role: RLS deliberately has no UPDATE policy (see migration).
    // Scoping by user_id below is what keeps users to their own tokens.
    const supabase = serverSupabaseServiceRole<Database>(event);
    const { data, error } = await supabase
        .from('mcp_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user.sub)
        .is('revoked_at', null)
        .select('id');

    if (error) {
        throw createError({ statusCode: 500, message: 'Failed to revoke token' });
    }
    if (!data?.length) {
        throw createError({ statusCode: 404, message: 'Token not found' });
    }

    return { id, revoked: true };
});
