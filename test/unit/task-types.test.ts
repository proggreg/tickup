import { describe, expect, it } from 'vitest';
import {
    DEFAULT_TASK_TYPES,
    MAX_TASK_TYPE_LENGTH,
    canonicalTaskType,
    findTaskType,
    normaliseTaskType,
    taskTypeOptions,
} from '../../app/utils/taskTypes';

describe('task types', () => {
    it('has no type for empty values', () => {
        expect(findTaskType(null)).toBeNull();
        expect(findTaskType(undefined)).toBeNull();
        expect(findTaskType('   ')).toBeNull();
    });

    it('resolves built-in types case-insensitively', () => {
        expect(findTaskType('bug')?.label).toBe('Bug');
        expect(findTaskType('Feature')?.value).toBe('feature');
    });

    it('treats any other value as a custom type', () => {
        expect(findTaskType('  Tech   debt ')).toEqual({
            value: 'Tech debt',
            label: 'Tech debt',
            color: 'secondary',
            icon: 'mdi-tag-outline',
        });
    });

    it('stores built-in types lowercase and custom types as typed', () => {
        expect(canonicalTaskType('BUG')).toBe('bug');
        expect(canonicalTaskType('  Tech   debt ')).toBe('Tech debt');
        expect(canonicalTaskType('')).toBeNull();
        expect(canonicalTaskType(null)).toBeNull();
    });

    it('normalises whitespace and caps the length', () => {
        expect(normaliseTaskType('  a   b ')).toBe('a b');
        expect(normaliseTaskType(null)).toBe('');
        expect(normaliseTaskType('x'.repeat(100))).toHaveLength(MAX_TASK_TYPE_LENGTH);
    });

    it('lists built-in types first, then each custom type once', () => {
        const options = taskTypeOptions(['Spike', 'bug', 'spike', null, '', 'Research']);

        expect(options.map((t) => t.label)).toEqual([
            ...DEFAULT_TASK_TYPES.map((t) => t.label),
            'Spike',
            'Research',
        ]);
    });
});
