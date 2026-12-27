import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

/**
 * Every todo due from `start` up to, but not including, `end`, subtasks included.
 * `inProgress` adds the ones that start before `end` and are due after it.
 * Pass a user-scoped client: row-level security limits it to that user's todos.
 */
export async function getTodosBetween(
    supabase: SupabaseClient,
    { start, end, inProgress = false }: { start: string; end: string; inProgress?: boolean },
) {
    const todos: Record<string, unknown>[] = [];

    // Supabase caps each response (1000 rows by default), so page through them all.
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
            .from('Todos')
            .select('*')
            .gte('due_date', start)
            .or(`due_date.lt."${end}"${inProgress ? `,start_date.lt."${end}"` : ''}`)
            .order('due_date')
            .order('id')
            .range(from, from + PAGE_SIZE - 1);

        if (error) {
            console.error('Supabase error:', error);
            throw createError({ statusCode: 500, statusMessage: 'Failed to load todos' });
        }

        todos.push(...(data ?? []));
        if (!data || data.length < PAGE_SIZE) return todos;
    }
}
