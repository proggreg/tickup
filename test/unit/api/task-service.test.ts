import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { TaskService } from '../../../server/utils/tasks';

function createMockSupabase() {
    const select = vi.fn().mockResolvedValue({ data: [], error: null });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    return { supabase: { from } as unknown as SupabaseClient, from, insert };
}

describe('TaskService.create', () => {
    it('defaults status to Open when no status is given', async () => {
        const { supabase, from, insert } = createMockSupabase();

        await new TaskService(supabase).create({ name: 'No status' } as Task);

        expect(from).toHaveBeenCalledWith('Todos');
        expect(insert).toHaveBeenCalledWith([{ name: 'No status', status: 'Open' }]);
    });

    it.each([null, undefined, '', '   '])('defaults status to Open when status is %j', async (status) => {
        const { supabase, insert } = createMockSupabase();

        await new TaskService(supabase).create({ name: 'Blank status', status } as unknown as Task);

        expect(insert).toHaveBeenCalledWith([{ name: 'Blank status', status: 'Open' }]);
    });

    it('keeps the status when one is given', async () => {
        const { supabase, insert } = createMockSupabase();

        await new TaskService(supabase).create({ name: 'Has status', status: 'In Progress' } as Task);

        expect(insert).toHaveBeenCalledWith([{ name: 'Has status', status: 'In Progress' }]);
    });
});
