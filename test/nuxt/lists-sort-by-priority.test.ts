import { describe, expect, it, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useListsStore } from '../../app/stores/lists';

describe('lists store - sortByPriority', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('orders todos high, medium, low, none when descending', () => {
        const store = useListsStore();
        store.currentList.todos = [
            { name: 'no priority', priorityLev: '' },
            { name: 'low', priorityLev: 'low' },
            { name: 'high', priorityLev: 'high' },
            { name: 'medium', priorityLev: 'medium' },
        ] as Task[];

        store.sortByPriority('descending');

        expect(store.currentList.todos.map((t) => t.name)).toEqual([
            'high',
            'medium',
            'low',
            'no priority',
        ]);
    });

    // Regression: the up (ascending) arrow sorted high to low.
    it('orders todos none, low, medium, high when ascending', () => {
        const store = useListsStore();
        store.currentList.todos = [
            { name: 'high', priorityLev: 'high' },
            { name: 'no priority', priorityLev: '' },
            { name: 'medium', priorityLev: 'medium' },
            { name: 'low', priorityLev: 'low' },
        ] as Task[];

        store.sortByPriority('ascending');

        expect(store.currentList.todos.map((t) => t.name)).toEqual([
            'no priority',
            'low',
            'medium',
            'high',
        ]);
    });

    // Regression: choosing "Default" after "Priority" in List/Sort.vue left the
    // list in priority order because the default branch did nothing.
    it('sortByOrder restores the saved order after a priority sort', () => {
        const store = useListsStore();
        store.currentList.todos = [
            { name: 'first', order: 0, priorityLev: 'low' },
            { name: 'unordered newer', priorityLev: 'high', createdAt: '2026-02-01T00:00:00Z' },
            { name: 'second', order: 1, priorityLev: 'high' },
            { name: 'third', order: 2, priorityLev: '' },
            { name: 'unordered older', priorityLev: 'high', createdAt: '2026-01-01T00:00:00Z' },
        ] as Task[];

        store.sortByPriority('ascending');
        store.sortByOrder();

        expect(store.currentList.todos.map((t) => t.name)).toEqual([
            'first',
            'second',
            'third',
            'unordered older',
            'unordered newer',
        ]);
    });
});
