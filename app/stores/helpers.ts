export const createNewListState = (): List => ({
    name: '',
    todos: [],
    icon: 'mdi-format-list-bulleted',
    listType: 'simple',
});

export const createNewTodoState = (): Task => ({
    name: '',
    status: 'Open',
    desc: '',
    edit: false,
    color: '#87909e',
    links: [],
    attachments: [],
    priorityLev: '',
});

/**
 * The [start, end) bounds of the user's local "today" as ISO strings.
 * Sent with today/overdue queries so the server (which runs in UTC) filters
 * by the user's day rather than its own.
 */
export function localDayRange(now = new Date()) {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start: start.toISOString(), end: end.toISOString() };
}

/** Depth-first search for a task in a tree of tasks nested by `subtasks`. */
export function findInTree(todos: Task[], id: string | number | undefined): Task | undefined {
    if (id === undefined || id === null) return undefined;
    for (const todo of todos) {
        if (String(todo.id) === String(id)) return todo;
        const found = findInTree(todo.subtasks ?? [], id);
        if (found) return found;
    }
    return undefined;
}

/** A copy of the tree's top level without the task `id`, removed from every level. */
export function removeFromTree(todos: Task[], id: string | number | undefined): Task[] {
    if (id === undefined || id === null) return todos;
    const kept = todos.filter((todo) => String(todo.id) !== String(id));
    for (const todo of kept) {
        if (todo.subtasks?.length) todo.subtasks = removeFromTree(todo.subtasks, id);
    }
    return kept;
}

/** Every task in the tree, parents before their subtasks. */
export function flattenTree(todos: Task[]): Task[] {
    return todos.flatMap((todo) => [todo, ...flattenTree(todo.subtasks ?? [])]);
}
