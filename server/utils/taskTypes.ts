import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

/**
 * Distinct task types on the todos the client can see, sorted by name.
 * Pass a user-scoped client: row-level security limits it to that user's todos.
 */
export async function getUsedTaskTypes(supabase: SupabaseClient): Promise<string[]> {
    const types = new Set<string>();

    // Supabase caps each response (1000 rows by default), so page through every typed todo.
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
            .from('Todos')
            .select('type')
            .not('type', 'is', null)
            .order('id')
            .range(from, from + PAGE_SIZE - 1);

        if (error) throw error;

        for (const row of (data ?? []) as { type: string | null }[]) {
            const type = row.type?.trim();
            if (type) types.add(type);
        }

        if (!data || data.length < PAGE_SIZE) break;
    }

    return [...types].sort((a, b) => a.localeCompare(b));
}
