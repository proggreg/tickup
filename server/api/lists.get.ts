import { serverSupabaseClient } from '#supabase/server';

export default defineEventHandler(async (event) => {
    try {
        const client = await serverSupabaseClient(event);
        const { data, error } = await client
            .from('Lists')
            // openTodos: count of open top-level todos per list, for the mobile
            // homepage's "My Lists". Same open rule as the overdue query.
            .select('*, openTodos:Todos(count)')
            .is('openTodos.parent_id', null)
            .or('status.is.null,and(status.not.ilike.closed,status.not.ilike.done)', {
                referencedTable: 'openTodos',
            })
            .order('id', { ascending: true });

        if (error) {
            throw createError({
                statusCode: 500,
                statusMessage: error.message,
            });
        }

        // Transform snake_case fields to camelCase for API response
        return (data || []).map(({ openTodos, ...list }) => ({
            ...list,
            openCount: (openTodos as { count: number }[] | null)?.[0]?.count ?? 0,
            userId: list.user_id,
            createdAt: list.created_at,
            updatedAt: list.updated_at,
        }));
    }
    catch (error) {
        console.error('Error fetching lists:', error);
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch lists',
        });
    }
});
