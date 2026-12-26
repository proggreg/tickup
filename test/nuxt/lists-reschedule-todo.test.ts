import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useListsStore } from '../../app/stores/lists';

const original = new Date(2031, 4, 14, 9, 30).toISOString();
const moved = new Date(2031, 4, 20, 9, 30).toISOString();
const day = new Date(2031, 4, 20);

describe('lists store - rescheduleTodo', () => {
    const task = () => ({ id: '7', name: 'Dentist', dueDate: original }) as Task;

    function storeWithCopies() {
        const store = useListsStore();
        store.currentList.todos = [task()];
        store.calendarTodos = [task(), { id: '8', name: 'Other', dueDate: original } as Task];
        store.todaysTodos = [task()];
        store.overdueTodos = [task()];
        store.recentTodos = [task()];
        store.currentTodo = task();
        const dates = () => [
            store.currentList.todos![0]!.dueDate,
            store.calendarTodos[0]!.dueDate,
            store.todaysTodos[0]!.dueDate,
            store.overdueTodos[0]!.dueDate,
            store.recentTodos[0]!.dueDate,
            store.currentTodo.dueDate,
        ];
        return { store, dates };
    }

    beforeEach(() => {
        setActivePinia(createPinia());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('saves only the new date, keeping the time, and updates every copy', async () => {
        const fetchMock = vi.fn(async () => ({ id: '7' }));
        vi.stubGlobal('$fetch', fetchMock);
        const { store, dates } = storeWithCopies();

        await store.rescheduleTodo(store.calendarTodos[0]!, day);

        expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/todo/7', {
            method: 'PUT',
            body: { id: '7', dueDate: moved },
        });
        expect(dates()).toEqual(Array(6).fill(moved));
        expect(store.calendarTodos[1]!.dueDate).toBe(original);
    });

    it('moves the start date by as many days, and puts both back when saving fails', async () => {
        const fetchMock = vi.fn(async () => ({ id: '7' }));
        vi.stubGlobal('$fetch', fetchMock);
        const store = useListsStore();
        const startDate = new Date(2031, 4, 12).toISOString();
        const span = { ...task(), startDate };
        store.calendarTodos = [span];
        store.currentTodo = { ...span };

        // Picked up on the 13th, a day after it starts, and dropped on the 15th.
        await store.rescheduleTodo(
            store.calendarTodos[0]!,
            new Date(2031, 4, 15),
            new Date(2031, 4, 13),
        );

        const movedDates = {
            startDate: new Date(2031, 4, 14).toISOString(),
            dueDate: new Date(2031, 4, 16, 9, 30).toISOString(),
        };
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/todo/7', {
            method: 'PUT',
            body: { id: '7', ...movedDates },
        });
        expect(store.currentTodo).toMatchObject(movedDates);

        fetchMock.mockRejectedValue(new Error('offline'));
        await expect(store.rescheduleTodo(store.calendarTodos[0]!, day)).rejects.toThrow('offline');
        expect(store.calendarTodos[0]).toMatchObject(movedDates);
        expect(store.currentTodo).toMatchObject(movedDates);
    });

    it('puts every copy back and throws when saving fails', async () => {
        vi.stubGlobal(
            '$fetch',
            vi.fn(async () => Promise.reject(new Error('offline'))),
        );
        const { store, dates } = storeWithCopies();

        const saving = store.rescheduleTodo(store.calendarTodos[0]!, day);
        expect(dates()).toEqual(Array(6).fill(moved));

        await expect(saving).rejects.toThrow('offline');
        expect(dates()).toEqual(Array(6).fill(original));
    });

    it('goes back to the last saved date when two moves in a row fail', async () => {
        vi.stubGlobal(
            '$fetch',
            vi.fn(async () => Promise.reject(new Error('offline'))),
        );
        const { store, dates } = storeWithCopies();

        const results = await Promise.allSettled([
            store.rescheduleTodo(store.calendarTodos[0]!, day),
            store.rescheduleTodo(store.calendarTodos[0]!, new Date(2031, 4, 22)),
        ]);

        expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
        expect(dates()).toEqual(Array(6).fill(original));
    });

    it('is not undone by a refetch that read the old date', async () => {
        let savedDate = original;
        let finishSave = () => {};
        let finishFirstLoad = () => {};
        let loads = 0;
        vi.stubGlobal(
            '$fetch',
            vi.fn(async (url: string) => {
                if (url !== '/api/todos') {
                    await new Promise<void>((resolve) => (finishSave = resolve));
                    savedDate = moved;
                    return { id: '7' };
                }
                const read = [{ ...task(), dueDate: savedDate }];
                if (++loads === 2)
                    await new Promise<void>((resolve) => (finishFirstLoad = resolve));
                return read;
            }),
        );
        const { store } = storeWithCopies();

        // Loaded while the save is waiting.
        const saving = store.rescheduleTodo(store.calendarTodos[0]!, day);
        await store.getCalendarTodos('a', 'b');
        expect(store.calendarTodos[0]!.dueDate).toBe(moved);

        // Read before the save, but arriving after it.
        const loading = store.getCalendarTodos('a', 'b');
        finishSave();
        await saving;
        finishFirstLoad();
        await loading;
        expect(store.calendarTodos[0]!.dueDate).toBe(moved);
    });
});
