import { serverSupabaseClient } from '#supabase/server';

const PAGE_SIZE = 1000;

/** Distinct task types the signed-in user has used, so custom types can be picked again. */
export default defineEventHandler(async (event) => {
    const supabase = await serverSupabaseClient(event);

    const types = new Set<string>();

    // Supabase caps each response (1000 rows by default), so page through every typed todo.
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
            .from('Todos')
            .select('type')
            .not('type', 'is', null)
            .order('id')
            .range(from, from + PAGE_SIZE - 1);

        if (error) {
            console.error('fetch task types failed:', error);
            throw createError({ statusCode: 500, statusMessage: 'Failed to fetch task types' });
        }

        for (const row of (data ?? []) as { type: string | null }[]) {
            const type = row.type?.trim();
            if (type) types.add(type);
        }

        if (!data || data.length < PAGE_SIZE) break;
    }

    return [...types].sort((a, b) => a.localeCompare(b));
});
