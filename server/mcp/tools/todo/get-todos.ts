import { z } from 'zod';
import { callApi } from '../../utils/api';

export default defineMcpTool({
    name: 'get_todos',
    description:
        'Get todos. Pass `today` for todos due today or already started, `overdue` for overdue todos, or `due_from` and `due_to` for todos due in a date range (subtasks included), otherwise pass a `userId` to get all top-level todos for that user.',
    inputSchema: {
        today: z
            .boolean()
            .optional()
            .describe(
                'If true, return only todos due today, and open todos that have started but are not due yet',
            ),
        overdue: z.boolean().optional().describe('If true, return only overdue todos'),
        due_from: z
            .string()
            .optional()
            .describe(
                "Start of a due date range, inclusive, as an ISO date or datetime. Requires due_to. Include the UTC offset (e.g. 2026-07-15T00:00:00+01:00) to match the user's day",
            ),
        due_to: z
            .string()
            .optional()
            .describe('End of the due date range, exclusive. Requires due_from'),
        userId: z.string().optional().describe('User ID (used when no other filter is set)'),
    },
    handler: async (args) => {
        const query: Record<string, string> = {};
        if (args.today) query.today = '1';
        if (args.overdue) query.overdue = '1';
        if (args.due_from || args.due_to) {
            query.range = '1';
            query.start = args.due_from ?? '';
            query.end = args.due_to ?? '';
        }
        if (args.userId) query.id = args.userId;
        return await callApi('/api/todos', { query });
    },
});
