import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { createPinia, setActivePinia } from 'pinia';
import { useListsStore } from '../../app/stores/lists';

const { route, push } = vi.hoisted(() => ({
    route: { path: '/list/1', params: {} },
    push: vi.fn(),
}));
mockNuxtImport('useRoute', () => () => route);
mockNuxtImport('useRouter', () => () => ({ push, currentRoute: { value: route } }));
mockNuxtImport('useDisplay', () => () => ({ mobile: { value: true } }));

/** A $fetch whose POSTs stay pending until the test answers them, in any order. */
function stubFetch() {
    const posts: { resolve: (todo: unknown) => void; reject: (error: Error) => void }[] = [];
    const fetchMock = vi.fn((_url: string, options?: { method?: string }) =>
        options?.method === 'POST'
            ? new Promise((resolve, reject) => posts.push({ resolve, reject }))
            : Promise.resolve({}),
    );
    vi.stubGlobal('$fetch', fetchMock);
    return { posts, fetchMock };
}

const newTask = (name: string) => ({ name, status: 'Open' }) as Task;
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('lists store - using a task while it is still being added', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        route.path = '/list/1';
        push.mockClear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('sets the id when the user has left the list before the save finishes', async () => {
        const { posts } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Dentist'));
        route.path = '/todo/3';
        posts[0]!.resolve({ id: 7 });
        await adding;

        expect(store.currentList.todos[0]!.id).toBe(7);
    });

    it('gives each task its own id when saves finish out of order', async () => {
        const { posts } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = [store.addTodo(newTask('First')), store.addTodo(newTask('Second'))];
        posts[1]!.resolve({ id: 2 });
        posts[0]!.resolve({ id: 1 });
        await Promise.all(adding);

        expect(store.currentList.todos.map((t) => [t.name, t.id])).toEqual([
            ['First', 1],
            ['Second', 2],
        ]);
    });

    it('waits for the id before opening the task page', async () => {
        const { posts } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Dentist'));
        useTodoActions().openTodo(store.currentList.todos[0]!);
        await flush();
        expect(push).not.toHaveBeenCalled();

        posts[0]!.resolve({ id: 7 });
        await adding;
        await flush();
        expect(push).toHaveBeenCalledExactlyOnceWith('/todo/7');
    });

    it('stays on the list when the task being opened fails to save', async () => {
        const { posts } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Dentist'));
        useTodoActions().openTodo(store.currentList.todos[0]!);
        posts[0]!.reject(new Error('offline'));

        await expect(adding).rejects.toThrow('offline');
        await flush();
        expect(push).not.toHaveBeenCalled();
    });

    it('does not hold up saves to other tasks', async () => {
        const { posts, fetchMock } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Slow'));
        const editing = store.updateTodo(store.currentList.todos[0]!);
        await store.updateTodo({ ...newTask('Other'), id: '8' } as Task);
        expect(fetchMock).toHaveBeenLastCalledWith('/api/todo/8', expect.anything());

        posts[0]!.resolve({ id: 7 });
        await Promise.all([adding, editing]);
    });

    it('waits for the id before moving a task to another day', async () => {
        const { posts, fetchMock } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Dentist'));
        const moving = store.rescheduleTodo(store.currentList.todos[0]!, new Date(2031, 4, 20));
        await flush();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        posts[0]!.resolve({ id: 7 });
        await Promise.all([adding, moving]);
        expect(fetchMock).toHaveBeenLastCalledWith('/api/todo/7', expect.anything());
        expect(new Date(store.currentList.todos[0]!.dueDate!).getDate()).toBe(20);
    });

    it('ends on the last day chosen when a task is moved twice while being added', async () => {
        const { posts } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];
        const task = { ...newTask('Dentist'), dueDate: new Date(2031, 4, 10).toISOString() };

        const adding = store.addTodo(task as Task);
        const shown = store.currentList.todos[0]!;
        const moves = [12, 15].map((day) => store.rescheduleTodo(shown, new Date(2031, 4, day)));

        posts[0]!.resolve({ id: 7 });
        await Promise.all([adding, ...moves]);
        expect(new Date(shown.dueDate!).getDate()).toBe(15);
    });

    it('waits for the id before saving an edit', async () => {
        const { posts, fetchMock } = stubFetch();
        const store = useListsStore();
        store.currentList.todos = [];

        const adding = store.addTodo(newTask('Dentist'));
        const task = store.currentList.todos[0]!;
        task.priorityLev = 'high';
        const updating = store.updateTodo(task);
        await flush();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        posts[0]!.resolve({ id: 7 });
        await Promise.all([adding, updating]);
        expect(fetchMock).toHaveBeenLastCalledWith(
            '/api/todo/7',
            expect.objectContaining({ method: 'PUT' }),
        );
    });
});
