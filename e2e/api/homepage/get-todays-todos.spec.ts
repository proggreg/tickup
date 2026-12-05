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
});
