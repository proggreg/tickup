import { test, expect } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { createTodo } from '../helpers/todos';
import { createList } from '../helpers/lists';

test.describe('GET /api/lists - openCount', () => {
    test('counts open top-level todos and leaves out closed, done and subtasks', async ({
        request,
    }) => {
        const testId = uuidv4();
        const list = await createList(request, { name: `Open Count ${testId}` });
        const empty = await createList(request, { name: `Open Count Empty ${testId}` });
        const due = new Date();

        const parent = await createTodo(request, {
            name: `Open ${testId}`,
            dueDate: due,
            listId: list.id,
            status: 'Open',
        });
        await createTodo(request, {
            name: `In progress ${testId}`,
            dueDate: due,
            listId: list.id,
            status: 'In Progress',
        });
        await createTodo(request, {
            name: `No status ${testId}`,
            dueDate: due,
            listId: list.id,
            status: null,
        });
        await createTodo(request, {
            name: `Closed ${testId}`,
            dueDate: due,
            listId: list.id,
            status: 'Closed',
        });
        await createTodo(request, {
            name: `Done ${testId}`,
            dueDate: due,
            listId: list.id,
            status: 'done',
        });
        await createTodo(request, {
            name: `Subtask ${testId}`,
            dueDate: due,
            listId: list.id,
            status: 'Open',
            parentId: parent.id,
        });

        const response = await request.get('/api/lists');
        expect(response.ok()).toBeTruthy();
        const lists = await response.json();

        expect(lists.find((l) => l.id === list.id)?.openCount).toBe(3);
        // A list with no todos is still returned, with 0.
        expect(lists.find((l) => l.id === empty.id)?.openCount).toBe(0);
        // The embedded relation isn't leaked into the response.
        expect(lists.find((l) => l.id === list.id)).not.toHaveProperty('openTodos');
    });
});
