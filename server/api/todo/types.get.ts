import { serverSupabaseClient } from '#supabase/server';

/** Distinct task types the signed-in user has used, so custom types can be picked again. */
export default defineEventHandler(async (event) => {
    const supabase = await serverSupabaseClient(event);

    try {
        return await getUsedTaskTypes(supabase);
    } catch (error) {
        console.error('fetch task types failed:', error);
        throw createError({ statusCode: 500, statusMessage: 'Failed to fetch task types' });
    }
});
