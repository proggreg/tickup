import { describe, it, expect } from 'vitest';
import { nestSubtasks } from '../../../server/utils/subtasks';
import { findInTree, flattenTree, removeFromTree } from '../../../app/stores/helpers';

const row = (id: number, parent_id: number | null = null) => ({ id, name: `t${id}`, parent_id });

describe('nestSubtasks', () => {
    it('keeps subtasks out of the top level and groups them under their parent', () => {
        const nested = nestSubtasks([row(1), row(2, 1), row(3), row(4, 1)]);

        expect(nested.map((t) => t.id)).toEqual([1, 3]);
        expect(nested[0]!.subtasks.map((t) => t.id)).toEqual([2, 4]);
        expect(nested[1]!.subtasks).toEqual([]);
    });

    it('nests subtasks of subtasks', () => {
        const nested = nestSubtasks([row(3, 2), row(1), row(2, 1)]);

        expect(nested.map((t) => t.id)).toEqual([1]);
        expect(nested[0]!.subtasks[0]!.id).toBe(2);
        expect(nested[0]!.subtasks[0]!.subtasks[0]!.id).toBe(3);
    });

    it('matches parent ids given as strings or numbers', () => {
        const nested = nestSubtasks([
            { id: '1', parent_id: null },
            { id: 2, parent_id: '1' },
        ]);
        expect(nested).toHaveLength(1);
        expect(nested[0]!.subtasks.map((t) => t.id)).toEqual([2]);
    });

    it('keeps a subtask whose parent is not present at the top level instead of dropping it', () => {
        const nested = nestSubtasks([row(1), row(5, 99)]);
        expect(nested.map((t) => t.id)).toEqual([1, 5]);
    });

    it('does not lose tasks caught in a parent cycle', () => {
        const nested = nestSubtasks([row(1, 2), row(2, 1)]);
        expect(
            flattenTree(nested as any)
                .map((t) => t.id)
                .sort(),
        ).toEqual([1, 2]);
    });

    it('does not mutate its input', () => {
        const input = [row(1), row(2, 1)];
        nestSubtasks(input);
        expect(input[0]).not.toHaveProperty('subtasks');
    });
});

describe('task tree helpers', () => {
    const tree = (): Task[] => [
        {
            id: '1',
            name: 'a',
            subtasks: [{ id: '2', name: 'b', subtasks: [{ id: '3', name: 'c' }] }],
        },
        { id: '4', name: 'd' },
    ];

    it('findInTree finds tasks at any depth', () => {
        expect(findInTree(tree(), 3)?.name).toBe('c');
        expect(findInTree(tree(), '4')?.name).toBe('d');
        expect(findInTree(tree(), 99)).toBeUndefined();
    });

    it('removeFromTree removes a nested subtask', () => {
        const t = removeFromTree(tree(), '3');
        expect(flattenTree(t).map((x) => x.id)).toEqual(['1', '2', '4']);
    });

    it('removeFromTree removes a top-level task with its subtasks', () => {
        const t = removeFromTree(tree(), '1');
        expect(flattenTree(t).map((x) => x.id)).toEqual(['4']);
    });
});
