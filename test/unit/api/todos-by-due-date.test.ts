import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getTodosDueBetween } from '../../../server/utils/todosByDueDate';

type Page = { data: unknown[] | null; error: unknown };

/** A client whose query builder returns these pages, one per `.range()` call. */
function clientWith(pages: Page[]) {
    const range = vi.fn(async () => pages.shift()!);
    const builder: Record<string, unknown> = { range };
    for (const method of ['from', 'select', 'gte', 'lt', 'order']) {
        builder[method] = () => builder;
    }
    return { client: builder as unknown as SupabaseClient, range };
}

const rows = (count: number) => Array.from({ length: count }, (_, id) => ({ id }));
const bounds = { start: '2031-01-01T00:00:00.000Z', end: '2031-02-01T00:00:00.000Z' };

describe('getTodosDueBetween', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('keeps loading past the 1000 rows Supabase returns at once', async () => {
        const { client, range } = clientWith([
            { data: rows(1000), error: null },
            { data: rows(1), error: null },
        ]);

        expect(await getTodosDueBetween(client, bounds)).toHaveLength(1001);
        expect(range.mock.calls).toEqual([
            [0, 999],
            [1000, 1999],
        ]);
    });

    it('throws rather than returning part of the range when a page fails', async () => {
        vi.stubGlobal('createError', (e: { statusMessage: string }) => new Error(e.statusMessage));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { client } = clientWith([
            { data: rows(1000), error: null },
            { data: null, error: { message: 'timeout' } },
        ]);

        await expect(getTodosDueBetween(client, bounds)).rejects.toThrow('Failed to load todos');
    });
});
