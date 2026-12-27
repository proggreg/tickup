import { serverSupabaseClient } from '#supabase/server';
import { objectToCamel } from 'ts-case-convert';
import { parseRange, resolveDayRange } from '~~/server/utils/dayRange';
import { getTodosBetween } from '~~/server/utils/todosByDueDate';

// A closed task is neither overdue nor under way. Matches isTodoClosed's closed/done,
// case-insensitive (but untrimmed). A plain neq would also drop null statuses,
// because NULL <> 'Closed' isn't true in SQL.
const NOT_CLOSED = 'status.is.null,and(status.not.ilike.closed,status.not.ilike.done)';

export default defineEventHandler(async (event) => {
    const query = getQuery(event);

    // Outside the try below, which turns errors into an empty list: a calendar
    // that failed to load must not look like one with no tasks.
    if (query.range) {
        const range = parseRange(query);
        if (!range) {
            throw createError({
                statusCode: 400,
                statusMessage: 'start and end must be valid dates, with start before end',
            });
        }
        const supabase = await serverSupabaseClient(event);
        const todos = await getTodosBetween(supabase, {
            ...range,
            inProgress: query.inProgress === 'true',
        });
        return todos.map((todo) => objectToCamel(todo));
    }

    try {
        const supabase = await serverSupabaseClient(event);

        if (query.today) {
            const { start, end } = resolveDayRange(query);

            const { data, error } = await supabase
                .from('Todos')
                .select('*')
                // Due today, or open and already started but not yet due.
                .or(
                    `and(due_date.gte."${start}",due_date.lt."${end}"),` +
                        `and(start_date.lt."${end}",or(due_date.gte."${end}",due_date.is.null),or(${NOT_CLOSED}))`,
                );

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
                .or(NOT_CLOSED)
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
