import { mcpSupabaseClient, mcpUserId } from '../../utils/auth';
import { DEFAULT_TASK_TYPES, taskTypeOptions } from '~~/app/utils/taskTypes';

export default defineMcpTool({
    name: 'get_task_types',
    description:
        'List task types: the built-in types (bug, feature, task, chore) and any custom types used on your todos. Use a `value` as `type` in create_todo, update_todo or search_todos.',
    inputSchema: {},
    handler: async () => {
        const event = useEvent();
        await mcpUserId(event);
        const supabase = await mcpSupabaseClient(event);

        try {
            const used = await getUsedTaskTypes(supabase);
            const builtIn = new Set(DEFAULT_TASK_TYPES.map((t) => t.value));
            return taskTypeOptions(used).map(({ value, label }) => ({
                value,
                label,
                builtIn: builtIn.has(value),
            }));
        } catch (error) {
            console.error('get task types failed:', error);
            return [
                {
                    isError: true,
                    message:
                        (error as Record<string, unknown>)?.message || 'Failed to get task types',
                },
            ];
        }
    },
});
