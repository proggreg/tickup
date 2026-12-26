import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

/**
 * Every todo with a day from `start` up to, but not including, `end`, subtasks included.
 * A todo runs from its start date to its due date, or is only on its due date without one.
 * Pass a user-scoped client: row-level security limits it to that user's todos.
 */
export async function getTodosBetween(
    supabase: SupabaseClient,
    { start, end }: { start: string; end: string },
) {
    const todos: Record<string, unknown>[] = [];

    // Supabase caps each response (1000 rows by default), so page through them all.
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
            .from('Todos')
            .select('*')
            .gte('due_date', start)
            .or(`due_date.lt."${end}",start_date.lt."${end}"`)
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
