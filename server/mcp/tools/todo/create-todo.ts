import { z } from 'zod';
import { mcpSupabaseClient, mcpUserId } from '../../utils/auth';
import { TaskService } from '~~/server/utils/tasks';
import { canonicalTaskType } from '~~/app/utils/taskTypes';

export default defineMcpTool({
    name: 'create_todo',
    description: 'Create a new todo. Pass `parent_id` to create a subtask.',
    inputSchema: {
        name: z.string().describe('Todo name/title'),
        list_id: z.string().optional().describe('List ID to add the todo to'),
        parent_id: z.string().optional().describe('Parent todo ID (creates a subtask)'),
        description: z.string().optional(),
        status: z.string().optional().describe('Todo status. Defaults to Open.'),
        priority: z.string().optional(),
        start_date: z.string().optional().describe('When work on the todo begins (ISO 8601)'),
        due_date: z.string().optional().describe('Due date (ISO 8601)'),
        notification_date_time: z.string().optional().describe('Reminder date/time (ISO 8601)'),
        order: z.number().optional(),
        github_branch_name: z.string().optional(),
        type: z
            .string()
            .optional()
            .describe(
                'Task type: bug, feature, task, chore, or a custom type name (see get_task_types)',
            ),
    },
    handler: async (args) => {
        const event = useEvent();
        await mcpUserId(event);
        const supabase = await mcpSupabaseClient(event);
        const tasks = new TaskService(supabase);

        // Remap description to desc (database column name)
        const { description, type, ...otherArgs } = args;
        const createData = {
            ...otherArgs,
            ...(description && { desc: description }),
            // Built-in types are stored lowercase (e.g. "Bug" -> "bug"), as the app does.
            ...(type !== undefined && { type: canonicalTaskType(type) }),
        };

        const { data, error } = await tasks.create(createData as unknown as Task);

        if (error) {
            console.error('Create error:', error);
            return [
                {
                    isError: true,
                    message:
                        (error as unknown as Record<string, unknown>).message || 'Create failed',
                },
            ];
        }

        if (!data || data.length === 0) {
            return [
                {
                    isError: true,
                    message: 'Failed to create todo',
                },
            ];
        }

        return data;
    },
});
