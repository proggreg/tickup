import { describe, expect, it, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useListsStore } from '../../app/stores/lists';

// Regression for task 7792: the home page's overdue counts used
// overdueTodos.length, so a todo ticked closed in the Overdue list still
// counted as overdue until the next fetch.
describe('lists store - openOverdueTodos', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('leaves out closed and done todos and keeps open, in-progress and null-status ones', () => {
        const store = useListsStore();
        store.overdueTodos = [
            { id: '1', name: 'open', status: 'Open' },
            { id: '2', name: 'in progress', status: 'In Progress' },
            { id: '3', name: 'no status', status: undefined },
            // The API returns null, not undefined, for a todo with no status.
            { id: '6', name: 'null status', status: null as unknown as undefined },
            { id: '4', name: 'closed', status: 'Closed' },
            { id: '5', name: 'done', status: 'done' },
        ] as Task[];

        expect(store.openOverdueTodos.map((todo) => todo.name)).toEqual([
            'open',
            'in progress',
            'no status',
            'null status',
        ]);
    });

    it('drops a todo from the count as soon as it is closed', () => {
        const store = useListsStore();
        store.overdueTodos = [
            { id: '1', name: 'a', status: 'Open' },
            { id: '2', name: 'b', status: 'Open' },
        ] as Task[];
        expect(store.openOverdueTodos).toHaveLength(2);

        // What setClosed does when a todo is ticked in the Overdue list.
        store.overdueTodos[0].status = 'Closed';

        expect(store.openOverdueTodos).toHaveLength(1);
        // The ticked todo stays in the list so it can be shown under "Closed".
        expect(store.overdueTodos).toHaveLength(2);
    });
});
