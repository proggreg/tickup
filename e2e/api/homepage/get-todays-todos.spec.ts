import { test, expect } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { createTodo } from '../helpers/todos';
import { createList } from '../helpers/lists';

test.describe('Homepage - todos list', () => {
    test('should include todos created in a list', async ({ request }) => {
        const testId = uuidv4();

        const list = await createList(request, {
            name: `Test List ${testId}`,
        });

        const todoName = `Homepage List Todo ${testId}`;
        await createTodo(request, {
            name: todoName,
            dueDate: new Date(),
            listId: list.id,
        });

        const homepageTodosResponse = await request.get('/api/todos?today=true');
        const homepageTodos = await homepageTodosResponse.json();

        const listTodo = homepageTodos.find((todo) => todo.name === todoName);
        expect(listTodo).toBeTruthy();
    });

    test('should include subtasks of a todo', async ({ request }) => {
        const testId = uuidv4();

        const list = await createList(request, {
            name: `Test List ${testId}`,
        });

        const todoName = `Homepage List Todo ${testId}`;

        const todo = await createTodo(request, {
            name: todoName,
            dueDate: new Date(),
            listId: list.id,
        });

        console.log('Todo created in a list', todo);

        const subtaskName = `Homepage Subtask ${testId}`;

        const subTask = await createTodo(request, {
            name: subtaskName,
            dueDate: new Date(),
            parentId: todo.id,
        });

        console.log('Subtask Created: ', subTask);

        const homepageTodosResponse = await request.get('/api/todos?today=true');
        const homepageTodos = await homepageTodosResponse.json();

        const listTodo = homepageTodos.find((todo) => todo.name === subtaskName);

        expect(listTodo).toBeTruthy();
    });

    // Regression for task 3720: the server ran in UTC and ignored the user's
    // timezone, so a todo due at local midnight (e.g. 23:00Z the previous day
    // in UTC+1) was missing from "today". The client now sends its local day
    // bounds, which the server must honour.
    test('should use the client local day bounds when provided', async ({ request }) => {
        const testId = uuidv4();
        const list = await createList(request, { name: `Test List ${testId}` });

        // A UTC+1 user's 15 Jan 2020 runs from 14 Jan 23:00Z to 15 Jan 23:00Z.
        const start = '2020-01-14T23:00:00.000Z';
        const end = '2020-01-15T23:00:00.000Z';

        const insideName = `Local Midnight Todo ${testId}`;
        await createTodo(request, {
            name: insideName,
            dueDate: new Date(start),
            listId: list.id,
        });

        const outsideName = `Next Local Day Todo ${testId}`;
        await createTodo(request, {
            name: outsideName,
            dueDate: new Date(end),
            listId: list.id,
        });

        const response = await request.get('/api/todos', {
            params: { today: 'true', start, end },
        });
        const todos = await response.json();
        const names = todos.map((todo) => todo.name);

        expect(names).toContain(insideName);
        expect(names).not.toContain(outsideName);
    });

    test('should include open tasks that have started but are not due yet', async ({ request }) => {
        const id = uuidv4();
        const list = await createList(request, { name: `Test List ${id}` });
        const start = '2020-01-14T23:00:00.000Z';
        const end = '2020-01-15T23:00:00.000Z';
        const before = new Date('2020-01-10T00:00:00.000Z');
        const today = new Date(start);
        const after = new Date(end);

        const add = (name: string, todo: Partial<Parameters<typeof createTodo>[1]>) =>
            createTodo(request, { ...todo, name: `${name} ${id}`, listId: list.id });
        await add('Due later', { startDate: before, dueDate: after });
        await add('No due date', { startDate: before });
        await add('No status', { startDate: before, status: null });
        await add('Starts today', { startDate: today, dueDate: after });
        await add('Starts and due today', { startDate: today, dueDate: today });
        await add('Closed, due today', { dueDate: today, status: 'Closed' });
        await add('Starts tomorrow', { startDate: after, dueDate: after });
        await add('Closed, due later', { startDate: before, dueDate: after, status: 'Closed' });
        await add('Done, no due date', { startDate: before, status: 'Done' });
        await add('Overdue', { startDate: before, dueDate: before });
        await add('No dates', {});

        const response = await request.get('/api/todos', {
            params: { today: 'true', start, end },
        });
        const names = (await response.json())
            .map((todo) => todo.name)
            .filter((name) => name.includes(id))
            .map((name) => name.replace(` ${id}`, ''));

        expect(names.sort()).toEqual([
            'Closed, due today',
            'Due later',
            'No due date',
            'No status',
            'Starts and due today',
            'Starts today',
        ]);

        await request.delete(`/api/list/${list.id}`);
    });

    // Regression for task 7235: the today/overdue/all branches of /api/todos
    // hand-mapped snake_case columns and dropped priority_lev, so My Work never
    // showed a task's priority.
    test('should return priorityLev for today and overdue todos', async ({ request }) => {
        const testId = uuidv4();
        const list = await createList(request, { name: `Test List ${testId}` });

        const todayName = `Priority Today ${testId}`;
        await createTodo(request, {
            name: todayName,
            dueDate: new Date(),
            listId: list.id,
            priorityLev: 'high',
        });

        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 2);
        const overdueName = `Priority Overdue ${testId}`;
        await createTodo(request, {
            name: overdueName,
            dueDate: yesterday,
            listId: list.id,
            priorityLev: 'low',
        });

        const today = await (await request.get('/api/todos?today=true')).json();
        expect(today.find((todo) => todo.name === todayName)?.priorityLev).toBe('high');

        const overdue = await (await request.get('/api/todos?overdue=true')).json();
        expect(overdue.find((todo) => todo.name === overdueName)?.priorityLev).toBe('low');
    });
});
