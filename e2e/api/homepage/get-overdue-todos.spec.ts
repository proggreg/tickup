import { test, expect } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { createTodo } from '../helpers/todos';
import { createList } from '../helpers/lists';

test.describe('Homepage - overdue todos', () => {
    // Regression for task 7792: the overdue query only checked due_date and
    // parent_id, so closed todos were still counted as overdue.
    test('should leave out closed todos and keep open and null-status ones', async ({
        request,
    }) => {
        const testId = uuidv4();
        const list = await createList(request, { name: `Test List ${testId}` });

        const pastDue = new Date();
        pastDue.setDate(pastDue.getDate() - 2);

        const names = {
            closed: `Overdue Closed ${testId}`,
            lowerClosed: `Overdue lowercase closed ${testId}`,
            done: `Overdue Done ${testId}`,
            open: `Overdue Open ${testId}`,
            inProgress: `Overdue In Progress ${testId}`,
            noStatus: `Overdue No Status ${testId}`,
        };

        await createTodo(request, {
            name: names.closed,
            dueDate: pastDue,
            listId: list.id,
            status: 'Closed',
        });
        await createTodo(request, {
            name: names.lowerClosed,
            dueDate: pastDue,
            listId: list.id,
            status: 'closed',
        });
        await createTodo(request, {
            name: names.done,
            dueDate: pastDue,
            listId: list.id,
            status: 'Done',
        });
        await createTodo(request, {
            name: names.open,
            dueDate: pastDue,
            listId: list.id,
            status: 'Open',
        });
        await createTodo(request, {
            name: names.inProgress,
            dueDate: pastDue,
            listId: list.id,
            status: 'In Progress',
        });
        // A plain `neq('status', 'Closed')` would wrongly drop this one too.
        await createTodo(request, {
            name: names.noStatus,
            dueDate: pastDue,
            listId: list.id,
            status: null,
        });

        const response = await request.get('/api/todos?overdue=true');
        expect(response.ok()).toBeTruthy();
        const overdueNames = (await response.json()).map((todo) => todo.name);

        expect(overdueNames).not.toContain(names.closed);
        expect(overdueNames).not.toContain(names.lowerClosed);
        expect(overdueNames).not.toContain(names.done);
        expect(overdueNames).toContain(names.open);
        expect(overdueNames).toContain(names.inProgress);
        expect(overdueNames).toContain(names.noStatus);
    });
});
