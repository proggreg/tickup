import { describe, expect } from 'vitest';
import { bearerTest, mcpTest, parseToolResult } from '../fixtures/mcp';

function parseTodos(result: unknown): Record<string, unknown>[] {
    const contentArray = (result as Record<string, unknown>).content as unknown[];
    const content = contentArray[0] as Record<string, unknown>;
    return JSON.parse(content.text as string);
}

describe('get_todos MCP tool', () => {
    mcpTest('returns empty array when user has no todos', async ({ client }) => {
        const result = await client.callTool({
            name: 'get_todos',
            arguments: { today: true },
        });

        const todos = parseTodos(result);
        expect(Array.isArray(todos)).toBe(true);
        expect(todos).toHaveLength(0);
    });

    mcpTest(
        'returns created todo with correct structure including dueDate',
        async ({ client, createTodo }) => {
            const name = `test-todo-${crypto.randomUUID()}`;
            const dueDate = new Date();
            dueDate.setHours(12, 0, 0, 0);

            await createTodo({ name, dueDate: dueDate.toISOString() });

            const result = await client.callTool({
                name: 'get_todos',
                arguments: { today: true },
            });

            const todos = parseTodos(result);
            expect(Array.isArray(todos)).toBe(true);

            const found = todos.find((t) => t.name === name);
            expect(found).toBeDefined();
            expect(found).toMatchObject({
                id: expect.anything(),
                name,
                status: 'Open',
                dueDate: expect.any(String),
            });
        },
    );

    mcpTest(
        'today includes a started todo that is due later, but not one yet to start',
        async ({ client, createTodo }) => {
            const id = crypto.randomUUID();
            const day = (offset: number) => {
                const date = new Date();
                date.setDate(date.getDate() + offset);
                return date.toISOString();
            };
            await createTodo({ name: `started-${id}`, startDate: day(-1), dueDate: day(7) });
            await createTodo({ name: `future-${id}`, startDate: day(2), dueDate: day(7) });

            const result = await client.callTool({
                name: 'get_todos',
                arguments: { today: true },
            });

            expect(parseTodos(result).map((t) => t.name)).toEqual([`started-${id}`]);
        },
    );

    mcpTest(
        'overdue filter returns empty array for new user with no overdue todos',
        async ({ client }) => {
            const result = await client.callTool({
                name: 'get_todos',
                arguments: { overdue: true },
            });

            const todos = parseTodos(result);
            expect(Array.isArray(todos)).toBe(true);
            expect(todos).toHaveLength(0);
        },
    );

    // Regression for task 7792: closed todos were returned as overdue.
    mcpTest(
        'overdue filter leaves out closed todos but keeps open and null-status ones',
        async ({ client, createTodo }) => {
            const id = crypto.randomUUID();
            const pastDue = new Date();
            pastDue.setDate(pastDue.getDate() - 2);
            const dueDate = pastDue.toISOString();

            await createTodo({ name: `closed-${id}`, dueDate, status: 'Closed' });
            await createTodo({ name: `open-${id}`, dueDate, status: 'Open' });
            await createTodo({ name: `no-status-${id}`, dueDate, status: null });

            const result = await client.callTool({
                name: 'get_todos',
                arguments: { overdue: true },
            });

            const names = parseTodos(result).map((t) => t.name);
            expect(names).not.toContain(`closed-${id}`);
            expect(names).toContain(`open-${id}`);
            expect(names).toContain(`no-status-${id}`);
        },
    );

    mcpTest(
        'due_from and due_to return todos due in that range, end excluded',
        async ({ client, createTodo }) => {
            const id = crypto.randomUUID();
            await createTodo({ name: `start-${id}`, dueDate: '2031-03-01T00:00:00.000Z' });
            await createTodo({ name: `end-${id}`, dueDate: '2031-03-02T00:00:00.000Z' });
            // In progress during the range, but not due in it.
            await createTodo({
                name: `running-${id}`,
                startDate: '2031-02-20T00:00:00.000Z',
                dueDate: '2031-03-09T00:00:00.000Z',
            });

            const result = await client.callTool({
                name: 'get_todos',
                arguments: { due_from: '2031-03-01', due_to: '2031-03-02' },
            });

            expect(parseTodos(result).map((t) => t.name)).toEqual([`start-${id}`]);
        },
    );

    mcpTest('reports an error when only one end of the range is given', async ({ client }) => {
        const result = await client.callTool({
            name: 'get_todos',
            arguments: { due_from: '2031-03-01' },
        });

        expect(result.isError).toBe(true);
    });

    mcpTest('returns error content for invalid argument type', async ({ client }) => {
        const result = await client.callTool({
            name: 'get_todos',
            arguments: { today: 'yes' as unknown as boolean },
        });

        expect(result.content).toBeDefined();
        expect(Array.isArray(result.content)).toBe(true);

        const contentArray = result.content as unknown[];
        const content = contentArray[0] as Record<string, unknown>;
        const text = content.text as string;
        expect(text).toContain('invalid_type');
    });

    mcpTest(
        'userId param returns top-level todos for that user',
        async ({ client, userId, createTodo }) => {
            const name = `test-todo-${crypto.randomUUID()}`;
            await createTodo({ name });

            const result = await client.callTool({
                name: 'get_todos',
                arguments: { userId },
            });

            const todos = parseTodos(result);
            expect(Array.isArray(todos)).toBe(true);

            const found = todos.find((t) => t.name === name);
            expect(found).toBeDefined();
            expect(found).toMatchObject({
                id: expect.anything(),
                name,
                status: 'Open',
            });
        },
    );
});

// Regression for task 13102: OAuth connectors send no session cookie, so this ran as an
// anonymous user and row-level security silently matched no rows.
describe('get_todos MCP tool with bearer token only', () => {
    const DAY = 24 * 60 * 60 * 1000;

    bearerTest('returns todos for each filter without a cookie', async ({ client }) => {
        const createDue = async (due: Date) => {
            const result = await client.callTool({
                name: 'create_todo',
                arguments: { name: `Bearer ${crypto.randomUUID()}`, due_date: due.toISOString() },
            });
            return parseToolResult<{ id: number }[]>(result)[0].id;
        };
        const getIds = async (args: Record<string, unknown>) => {
            const result = await client.callTool({ name: 'get_todos', arguments: args });
            return parseToolResult<{ id: number }[]>(result).map(({ id }) => id);
        };

        const now = new Date();
        const overdue = new Date(now.getTime() - 2 * DAY);
        const todayId = await createDue(now);
        const overdueId = await createDue(overdue);

        expect(await getIds({ today: true })).toEqual([todayId]);
        expect(await getIds({ overdue: true })).toEqual([overdueId]);
        expect(
            await getIds({
                due_from: overdue.toISOString(),
                due_to: new Date(now.getTime() + DAY).toISOString(),
            }),
        ).toEqual([overdueId, todayId]);
        expect((await getIds({})).sort()).toEqual([todayId, overdueId].sort());
    });
});
