import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server';
import type { Database } from '~/types/database.types';

export default defineEventHandler(async (event) => {
    const user = await serverSupabaseUser(event);
    if (!user) {
        throw createError({ statusCode: 401, message: 'Unauthorized' });
    }

    const supabase = await serverSupabaseClient<Database>(event);
    const { data, error } = await supabase
        .from('mcp_tokens')
        .select('id, name, prefix, created_at, last_used_at, expires_at')
        .eq('user_id', user.sub)
        .is('revoked_at', null)
        .order('created_at', { ascending: false });

    if (error) {
        throw createError({ statusCode: 500, message: 'Failed to fetch tokens' });
    }

    return (data ?? []).map(t => ({
        id: t.id,
        name: t.name,
        prefix: t.prefix,
        createdAt: t.created_at,
        lastUsedAt: t.last_used_at,
        expiresAt: t.expires_at,
    }));
});
