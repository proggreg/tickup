import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { TaskService } from '../../../server/utils/tasks';

function setup() {
    const insert = vi.fn((rows: Partial<Task>[]) => ({
        select: async () => ({ data: rows, error: null }),
    }));
    const supabase = { from: () => ({ insert }) } as unknown as SupabaseClient;
    return { insert, service: new TaskService(supabase) };
}

describe('TaskService.create', () => {
    it('defaults the status to Open when none is given', async () => {
        const { insert, service } = setup();

        await service.create({ name: 'No status' });

        expect(insert).toHaveBeenCalledWith([{ name: 'No status', status: 'Open' }]);
    });

    it('keeps the given status', async () => {
        const { insert, service } = setup();

        await service.create({ name: 'Started', status: 'In Progress' });

        expect(insert).toHaveBeenCalledWith([{ name: 'Started', status: 'In Progress' }]);
    });
});
