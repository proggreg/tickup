import { z } from 'zod';
import { objectToCamel } from 'ts-case-convert';
import { mcpSupabaseClient, mcpUserId } from '../../utils/auth';
import { canonicalTaskType } from '~~/app/utils/taskTypes';

export default defineMcpTool({
    name: 'search_todos',
    description:
        'Search todos by name (case-insensitive substring match). Pass `type` to only return todos of that type, e.g. all bugs with query "" and type "bug".',
    inputSchema: {
        query: z.string().describe('Search query'),
        type: z
            .string()
            .optional()
            .describe(
                'Only return todos of this type (case-insensitive), e.g. bug or feature. Blank means no type filter.',
            ),
    },
    handler: async ({ query, type }) => {
        const event = useEvent();
        await mcpUserId(event);
        const supabase = await mcpSupabaseClient(event);

        const { data: found, error } = await supabase
            .from('Todos')
            .select('*')
            .ilike('name', `%${query}%`)
            .order('created_at', { ascending: false });

        if (error) {
            return [
                {
                    isError: true,
                    message: error.message,
                },
            ];
        }

        // Filtered here rather than with ilike, where `%`, `_` and `*` in a type name would be wildcards.
        const typeFilter = canonicalTaskType(type)?.toLowerCase();
        const todos = typeFilter
            ? found.filter(
                  (todo: any) => canonicalTaskType(todo.type)?.toLowerCase() === typeFilter,
              )
            : found;

        const listIds = todos.filter((todo: any) => todo.list_id).map((todo: any) => todo.list_id);

        if (listIds.length > 0) {
            const { data: lists } = await supabase.from('Lists').select('*').in('id', listIds);

            todos.forEach((todo: any) => {
                if (!todo.list_id || !lists) return;
                const list = lists.find((l: any) => l.id === todo.list_id);
                todo.list = list;
            });
        }

        return (todos || []).map((todo: any) => objectToCamel(todo));
    },
});
