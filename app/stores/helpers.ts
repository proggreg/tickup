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
