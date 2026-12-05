import { objectToCamel } from 'ts-case-convert';
import { serverSupabaseClient } from '#supabase/server';

export default defineEventHandler(async (event) => {
    try {
        const { listId } = getQuery(event);
        if (listId) {
            const supabase = await serverSupabaseClient(event);
            // Top-level tasks, each with its subtasks nested under `subtasks`
            const { data, error } = await fetchListTodosWithSubtasks(supabase, String(listId));

            if (error) {
                throw createError({
                    statusCode: 500,
                    statusMessage: error.message,
                });
            }

            // Keep the original snake_case keys alongside camelCase ones: MCP tools read both
            return (data || []).map((todo) => ({ ...todo, ...objectToCamel(todo) }));
        }
        return [];
    } catch (e) {
        console.error('Error fetching list todos:', e);
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch todos',
        });
    }
});
