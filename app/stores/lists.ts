import { createNewTodoState, createNewListState, localDayRange } from './helpers';

// Serializes updateTodo calls so rapid bulk actions (e.g. checking several
// todos in quick succession) don't fire a burst of concurrent PUT requests,
// which was observed causing intermittent 500s (Bugsnag error 6a5cbb44fdca5cb0d6f889aa).
let updateQueue: Promise<unknown> = Promise.resolve();

type MovedDates = Pick<Task, 'startDate' | 'dueDate'>;

// Tasks moved to another day whose new dates are still being saved, by id.
const pendingMoves = new Map<string, { dates: MovedDates; saved: MovedDates; saving: number }>();
let finishedMoves = 0;

// Tasks shown in a list while the server is still creating them, so have no id yet.
const pendingAdds = new WeakMap<Task, Promise<Task>>();

export const useListsStore = defineStore('lists', {
    state: (): listsState => ({
        newTodo: createNewTodoState(),
        currentTodo: createNewTodoState(),
        newList: createNewListState(),
        currentList: createNewListState(),
        view: 'list',
        lists: [],
        todos: [],
        todaysTodos: [],
        overdueTodos: [],
        recentTodos: [],
        calendarTodos: [],
        calendarRange: null,
        panelOpen: false,
    }),
    getters: {
        // The API only returns open overdue todos, but a todo ticked on the home
        // page stays in overdueTodos (under "Closed") until the next fetch, so
        // counts must leave it out.
        openOverdueTodos(state): Task[] {
            const { isTodoClosed } = useTodoStatus();
            return state.overdueTodos.filter((todo: Task) => !isTodoClosed(todo.status));
        },
    },
    actions: {
        async addList(): Promise<List> {
            console.log('add list');

            if (this.newList) {
                try {
                    this.lists.push(this.newList);

                    const list = await $fetch<List>('/api/list', {
                        method: 'POST',
                        body: this.newList,
                    });

                    this.lists[this.lists.length - 1].id = list.id;

                    this.resetList();
                    return list;
                } catch (error: any) {
                    // Remove the list from the optimistic update
                    this.lists.pop();

                    // Set error using showError to trigger useError()
                    const errorMessage =
                        error?.data?.message || error?.message || 'Failed to create list';
                    showError({
                        statusCode: error?.statusCode || 500,
                        statusMessage: errorMessage,
                    });
                    throw error;
                }
            }
        },
        async updateList(listToUpdate?: List) {
            const { isOnline } = useOfflineSync();

            if (!listToUpdate) {
                listToUpdate = this.currentList;
            }

            if (!isOnline) {
                // logger.log('Skipping list update - offline')
                return;
            }

            await $fetch<List>(`/api/list/${listToUpdate.id}`, {
                method: 'PUT',
                body: listToUpdate,
            });
        },
        async deleteList(listId?: string) {
            if (!listId) {
                listId = this.currentList.id;
            }

            try {
                const route = useRoute();

                this.lists = this.lists.filter((list: List) => list.id !== listId);
                await $fetch<List>(`/api/list/${listId}`, {
                    method: 'DELETE',
                });

                // Only navigate away if we're currently viewing the list being deleted
                if (route.path.includes('/list/') && route.params?.id === listId) {
                    navigateTo('/');
                }
            } catch {
                // logger.error(err as Error, { component: 'ListsStore', function: 'deleteList', listId })
            }
        },
        setLists(lists: Array<List>) {
            this.lists = lists;
        },
        setListName(newName: string) {
            if (!this.currentList) {
                return;
            }
            this.currentList.name = newName;
        },
        setListTodos(todos: Task[]) {
            if (!todos || !todos.length) return;
            this.currentList.todos = todos;
        },
        async getListTodos(listId?: string): Promise<Task[]> {
            if (!listId) {
                listId = this.currentList.id;
            }
            const todos = await $fetch<Task[]>(`/api/list/todos`, { query: { listId } });
            const list = this.lists.find((l) => l.id === listId);
            if (list) {
                list.todos = todos;
            }
            if (this.currentList?.id === listId) {
                this.currentList.todos = todos;
            }
            return todos || [];
        },
        setCurrentList(list: List) {
            if (list) {
                this.currentList = list;
            }
        },
        async getCurrentList() {
            const route = useRoute();
            if (this.currentList.id == route.params.id) return;

            this.currentList = await $fetch(`/api/list/${route.params.id}`);
            console.log('get current list', this.currentList);
        },
        validateTodo(todo: Task) {
            let valid = true;
            if (!todo.name) {
                showError({
                    statusCode: 400,
                    statusMessage: 'Todo name is required',
                });
                valid = false;
            }
            return valid;
        },
        async addTodo(newTodo?: Task) {
            const todo =
                newTodo !== undefined && !(newTodo instanceof Event) ? newTodo : this.newTodo;
            const onCalendar = useRoute().path.startsWith('/calendar');
            console.debug('Create Todo', todo);

            if (!this.validateTodo(todo)) {
                return;
            }

            this.setTodoDetails(todo);

            this.optimisticallyUpdateTodos(todo);

            // Clear the input straight away so the text doesn't linger while the request is in flight
            this.resetTodo();

            const saving = $fetch<Task>('/api/todo', {
                method: 'POST',
                body: todo,
            }).then((createdTodo) => {
                console.debug('Todo created!', createdTodo);
                // Set it on this exact task: by now the user may have changed page
                // or added another one.
                reactive(todo).id = createdTodo.id;
                return createdTodo;
            });
            pendingAdds.set(toRaw(todo), saving);
            await saving;

            if (onCalendar && this.calendarRange) {
                // The todo is saved either way, so a failed refresh isn't a failed add.
                await this.getCalendarTodos(this.calendarRange.start, this.calendarRange.end).catch(
                    console.error,
                );
            }

            return todo;
        },
        /** Waits for a just-added task to get its id. Throws if it couldn't be saved. */
        async waitForTodoId(todo: Task) {
            if (!todo.id) await pendingAdds.get(toRaw(todo));
        },
        optimisticallyUpdateTodos(todo: Task) {
            const route = useRoute();
            if (route.path.includes('list')) {
                this.currentList.todos.push(todo);
            } else {
                this.todaysTodos.push(todo);
            }
        },
        setTodoDetails(todo: Task) {
            this.addListId(todo);

            this.setNewTodoDueDate(todo);
        },
        addListId(todo) {
            if (!todo.listId) {
                todo.listId = this?.currentList?.id;
            }
        },
        setNewTodoDueDate(todo: Task) {
            // Only todos added outside a list page (e.g. the homepage) default to today, because
            // the homepage only shows todos that have a due date.
            const isOnListPage = useRoute().path.startsWith('/list/');
            if (!todo.dueDate && !isOnListPage) {
                const now = new Date();
                const start = new Date(todo.startDate ?? now);
                // A task can't be due before it starts.
                todo.dueDate = start > now ? start : now;
            }
        },
        async updateTodo(todo?: Task) {
            if (!todo) {
                todo = this.currentTodo;
            }
            const targetTodo = todo;

            // Outside the queue, so a slow add doesn't hold up saves to other tasks.
            await this.waitForTodoId(targetTodo);

            const run = () =>
                $fetch<Task>(`/api/todo/${targetTodo.id}`, {
                    method: 'PUT',
                    body: targetTodo,
                });
            updateQueue = updateQueue.then(run, run);
            const updatedTodo = (await updateQueue) as Task;

            // Update local state to match server response
            if (this.currentTodo && this.currentTodo.id === updatedTodo.id) {
                const existingSubtasks = this.currentTodo.subtasks;
                if (existingSubtasks) this.currentTodo.subtasks = existingSubtasks;
            }

            return updatedTodo;
        },
        /**
         * Moves a task from one local day to another, keeping its time of day. Its
         * start and due dates move together; `from` is any day between them, and is
         * the due date by default. Shows the change at once; if saving fails, puts the
         * last saved dates back and throws.
         */
        async rescheduleTodo(todo: Task, to: Date, from: Date | string = todo.dueDate ?? to) {
            // Worked out before waiting below, so that if a task still being added is moved
            // twice, both moves count from the dates on screen and the last one wins.
            const days = daysBetween(from, to);
            const dates: MovedDates = {
                dueDate: moveByDays(todo.dueDate ?? to, days).toISOString(),
            };
            if (todo.startDate) dates.startDate = moveByDays(todo.startDate, days).toISOString();

            // Only wait when needed, so moving a saved task shows straight away.
            if (!todo.id) await this.waitForTodoId(todo);
            const id = String(todo.id);

            // The task can be moved again before the first move is saved, so keep
            // the dates the server last had rather than the ones on screen.
            const move = pendingMoves.get(id) ?? {
                dates,
                saved: { startDate: todo.startDate, dueDate: todo.dueDate },
                saving: 0,
            };
            move.dates = dates;
            move.saving++;
            pendingMoves.set(id, move);
            this.setLoadedDates(id, dates);

            try {
                // Only the dates, so edits to other fields made elsewhere aren't overwritten.
                await this.updateTodo({ id: todo.id, ...dates } as Task);
                move.saved = dates;
            } catch (error) {
                // Leave it alone if it has been moved again since.
                if (move.dates === dates) this.setLoadedDates(id, move.saved);
                throw error;
            } finally {
                move.saving--;
                if (!move.saving) pendingMoves.delete(id);
                finishedMoves++;
            }
        },
        /**
         * Sets the dates on every loaded copy of a task. Each list holds its own, and
         * some aren't refetched when their page opens again.
         */
        setLoadedDates(id: string, dates: MovedDates) {
            const loaded = [
                this.currentTodo,
                ...(this.currentList.todos ?? []),
                ...this.calendarTodos,
                ...this.todaysTodos,
                ...this.overdueTodos,
                ...this.recentTodos,
            ];
            for (const todo of loaded) {
                if (String(todo.id) === id) Object.assign(todo, dates);
            }
        },
        async fetchSubtasks(todoId: string | number) {
            const subtasks = await $fetch<Task[]>(`/api/todo/${todoId}/subtasks`);
            if (this.currentTodo && Number(this.currentTodo.id) === Number(todoId)) {
                this.currentTodo.subtasks = subtasks || [];
            }
            return subtasks || [];
        },
        async addSubtask(name: string, parentId: string | number) {
            const subtask = await $fetch<Task>('/api/todo', {
                method: 'POST',
                body: {
                    name,
                    status: 'Open',
                    parentId: Number(parentId),
                    color: '#87909e',
                    edit: false,
                    links: [],
                },
            });
            if (this.currentTodo?.subtasks) this.currentTodo.subtasks.push(subtask);
            else if (this.currentTodo) this.currentTodo.subtasks = [subtask];
            return subtask;
        },
        async deleteSubtask(subtaskId: string | number) {
            await $fetch(`/api/todo/${subtaskId}`, { method: 'DELETE' });
            if (this.currentTodo?.subtasks) {
                this.currentTodo.subtasks = this.currentTodo.subtasks.filter(
                    (s: Task) => String(s.id) !== String(subtaskId),
                );
            }
            this.calendarTodos = this.calendarTodos.filter(
                (todo: Task) => String(todo.id) !== String(subtaskId),
            );
        },
        debounceUpdateTodo: useDebounceFn(function (...args) {
            // @ts-expect-error: debounce context must be bound to the store, this workaround ensures correct `this`
            return (this.updateTodo as any).apply(this, args);
        }, 200),
        async deleteTodo(id: string) {
            await $fetch(`/api/todo/${id}`, { method: 'DELETE' });

            this.currentList.todos = this.currentList.todos.filter((todo: Task) => todo.id !== id);
            this.todaysTodos = this.todaysTodos.filter((todo: Task) => todo.id !== id);
            this.overdueTodos = this.overdueTodos.filter((todo: Task) => todo.id !== id);
            this.calendarTodos = this.calendarTodos.filter((todo: Task) => todo.id !== id);
            this.todos = this.todos.filter((todo: Task) => todo.id !== id);
            for (const list of this.lists) {
                if (list.todos) {
                    list.todos = list.todos.filter((todo: Task) => todo.id !== id);
                }
            }
        },
        async getTodo(id: string) {
            const { data } = await useFetch<Task>(`/api/todo/${id}`);

            if (data.value) {
                this.currentTodo = data.value;
            }

            return data;
        },
        async getTodos() {
            const { data } = await useFetch<Task[]>('/api/todos');

            if (data.value) {
                this.todos = data.value;
            }
        },

        setCurrentListName(name: string) {
            this.currentList.name = name;
        },
        setView(view: 'list' | 'board') {
            this.view = view;
        },
        setCurrentTodo(currentTodo: Task) {
            this.currentTodo = currentTodo;
        },
        setDueDate(date: Date) {
            if (this.currentTodo) {
                this.currentTodo.dueDate = date;
            }
        },
        setTaskName(name: string, index: number) {
            // Ensure the index is valid and the todo exists before setting the name
            if (
                !this.currentList ||
                !Array.isArray(this.currentList.todos) ||
                index < 0 ||
                index >= this.currentList.todos.length
            ) {
                return;
            }
            this.currentList.todos[index].name = name;
        },
        async getLists() {
            const lists = await $fetch<List[]>('/api/lists');
            this.setLists(lists);
        },
        async getList(id: string) {
            const { data } = await useFetch<List>(`/api/list/${id}`);

            if (data.value) {
                this.currentList = data.value;
                return this.currentList;
            }
        },
        async getTodaysTodos() {
            const todos = await $fetch<Task[]>('/api/todos', {
                query: { today: true, ...localDayRange() },
            });

            if (todos) {
                this.todaysTodos = todos;
            }
        },
        /** Loads every task with a day from `start` up to, but not including, `end` (ISO strings). */
        async getCalendarTodos(start: string, end: string) {
            this.calendarRange = { start, end };
            const movesBefore = finishedMoves;
            const todos = await $fetch<Task[]>('/api/todos', {
                query: { range: true, inProgress: true, start, end },
            });
            // Another month may have been asked for while this one was loading.
            if (this.calendarRange.start !== start || this.calendarRange.end !== end) return;

            // A move saved while this was loading may be missing from it.
            if (finishedMoves !== movesBefore) {
                await this.getCalendarTodos(start, end);
                return;
            }
            for (const todo of todos) {
                const move = pendingMoves.get(String(todo.id));
                if (move) Object.assign(todo, move.dates);
            }
            this.calendarTodos = todos;
        },
        async getRecentTodos() {
            const todos = await $fetch<Task[]>('/api/todos', {
                query: { recent: true },
            });
            if (todos) {
                this.recentTodos = todos;
            }
        },
        async getOverdueTodos() {
            const todos = await $fetch<Task[]>('/api/todos', {
                query: { overdue: true, ...localDayRange() },
            });

            if (todos) {
                this.overdueTodos = todos;
            }
        },
        sortByDate(newDirection: string) {
            this.currentList.todos.sort((a, b) => {
                const dateA = a.dueDate ? new Date(a.dueDate).getTime() : null;
                const dateB = b.dueDate ? new Date(b.dueDate).getTime() : null;

                if (!dateA && !dateB) {
                    return 0;
                }
                if (!dateA) {
                    return -1;
                }
                if (!dateB) {
                    return -1;
                }
                const result = dateA - dateB;

                return newDirection === 'ascending' ? result : -result;
            });
        },
        // Restore the list's saved order (what /api/list/:id returns). Todos without an
        // order go last, oldest first.
        sortByOrder() {
            const created = (t: Task) => (t.createdAt ? new Date(t.createdAt).getTime() : 0);
            this.currentList.todos.sort(
                (a, b) =>
                    (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY) ||
                    created(a) - created(b),
            );
        },
        // Ascending = lowest priority first (none, low, medium, high); descending = high first.
        sortByPriority(newDirection: string) {
            const rank: Record<string, number> = { low: 1, medium: 2, high: 3 };
            this.currentList.todos.sort((a, b) => {
                const rankA = rank[a.priorityLev?.toLowerCase() ?? ''] ?? 0;
                const rankB = rank[b.priorityLev?.toLowerCase() ?? ''] ?? 0;
                const result = rankA - rankB;

                return newDirection === 'ascending' ? result : -result;
            });
        },
        newResetAll() {
            this.resetList();
            this.resetTodo();
        },
        resetTodo() {
            this.newTodo = createNewTodoState();
        },
        resetList() {
            this.newList = createNewListState();
        },
    },
});
