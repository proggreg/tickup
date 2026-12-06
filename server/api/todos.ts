import { serverSupabaseClient } from '#supabase/server';
import { objectToCamel } from 'ts-case-convert';
import { resolveDayRange } from '~~/server/utils/dayRange';

export default defineEventHandler(async (event) => {
    try {
        const query = getQuery(event);
        const supabase = await serverSupabaseClient(event);

        if (query.today) {
            const { start, end } = resolveDayRange(query);

            const { data, error } = await supabase
                .from('Todos')
                .select('*')
                .gte('due_date', start)
                .lt('due_date', end);

            if (error) {
                console.error('Supabase error:', error);
                return [];
            }

            return (data || []).map((todo) => objectToCamel(todo));
        }

        if (query.recent) {
            const { data, error } = await supabase
                .from('Todos')
                .select('*, Lists(id, name)')
                .is('parent_id', null)
                .order('updated_at', { ascending: false, nullsFirst: false })
                .limit(25);

            if (error) {
                console.error('Supabase error:', error);
                return [];
            }

            return (data || []).map(({ Lists, ...todo }) => ({
                ...objectToCamel(todo),
                list: Lists ? objectToCamel(Lists) : null,
            }));
        }

        if (query.overdue) {
            const { start } = resolveDayRange(query);

            const { data, error } = await supabase
                .from('Todos')
                .select('*')
                .lt('due_date', start)
                .is('parent_id', null)
                // A closed task isn't overdue. Matches isTodoClosed's closed/done,
                // case-insensitive (but untrimmed). A plain neq would also drop null statuses,
                // because NULL <> 'Closed' isn't true in SQL.
                .or('status.is.null,and(status.not.ilike.closed,status.not.ilike.done)')
                .order('due_date', { ascending: false });

            if (error) {
                console.error('Supabase error:', error);
                return [];
            }

            return (data || []).map((todo) => objectToCamel(todo));
        }

        const { data, error } = await supabase.from('Todos').select('*').is('parent_id', null);

        if (error) {
            console.error('Supabase error:', error);
            return [];
        }

        return (data || []).map((todo) => objectToCamel(todo));
    } catch (error) {
        console.error('Error fetching todos:', error);
        return [];
    }
});
