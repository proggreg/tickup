import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createError, getQuery, type H3Event } from 'h3';

const { mcpSupabaseClient } = vi.hoisted(() => ({ mcpSupabaseClient: vi.fn() }));
vi.mock('../../../server/mcp/utils/auth', () => ({ mcpSupabaseClient }));

/** A client whose query builder resolves to this result, whatever is chained on it. */
function clientWith(result: { data: unknown[] | null; error: unknown }) {
    const builder: Record<string, unknown> = {
        then: (resolve: (value: unknown) => void) => resolve(result),
    };
    for (const method of ['select', 'gte', 'lt', 'is', 'or', 'order', 'limit', 'range']) {
        builder[method] = () => builder;
    }
    // Wrapped, as awaiting the builder itself would run the query.
    return { from: () => builder };
}

const paths = [
    '/api/todos',
    '/api/todos?today=1',
    '/api/todos?overdue=1',
    '/api/todos?recent=1',
    '/api/todos?range=1&start=2031-01-01&end=2031-01-02',
];

// Regression for task 13102: failed queries were returned as an empty list.
describe('GET /api/todos', () => {
    let handler: (event: H3Event) => Promise<unknown>;

    beforeEach(async () => {
        vi.stubGlobal('defineEventHandler', (fn: unknown) => fn);
        vi.stubGlobal('getQuery', getQuery);
        vi.stubGlobal('createError', createError);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        handler = (await import('../../../server/api/todos')).default as typeof handler;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it.each(paths)('%s reports a failed query as an error', async (path) => {
        mcpSupabaseClient.mockResolvedValue(
            clientWith({ data: null, error: { message: 'timeout' } }),
        );

        await expect(handler({ path } as H3Event)).rejects.toMatchObject({
            statusCode: 500,
            statusMessage: 'Failed to load todos',
        });
    });

    it.each(paths)('%s returns the matching todos in camelCase', async (path) => {
        mcpSupabaseClient.mockResolvedValue(
            clientWith({ data: [{ id: 1, due_date: '2031-01-01' }], error: null }),
        );

        expect(await handler({ path } as H3Event)).toMatchObject([
            { id: 1, dueDate: '2031-01-01' },
        ]);
    });
});
