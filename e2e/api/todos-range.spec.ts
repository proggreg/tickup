import { test, expect } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { createTodo } from './helpers/todos';
import { createList } from './helpers/lists';

const start = '2031-01-14T23:00:00.000Z';
const end = '2031-01-15T23:00:00.000Z';

test.describe('GET /api/todos?range', () => {
    test('returns todos due from start up to, but not including, end', async ({ request }) => {
        const id = uuidv4();
        const list = await createList(request, { name: `Range ${id}` });
        await createTodo(request, {
            name: `At start ${id}`,
            dueDate: new Date(start),
            listId: list.id,
        });
        await createTodo(request, {
            name: `At end ${id}`,
            dueDate: new Date(end),
            listId: list.id,
        });

        const response = await request.get('/api/todos', { params: { range: 'true', start, end } });

        expect(response.status()).toBe(200);
        const names = (await response.json()).map((todo) => todo.name);
        expect(names).toContain(`At start ${id}`);
        expect(names).not.toContain(`At end ${id}`);
    });

    test('also returns todos in progress during the range when asked', async ({ request }) => {
        const id = uuidv4();
        const list = await createList(request, { name: `Spans ${id}` });
        const add = async (name: string, startDate: string, dueDate: string) => {
            const response = await request.post('/api/todo', {
                data: {
                    name: `${name} ${id}`,
                    listId: list.id,
                    status: 'Open',
                    startDate,
                    dueDate,
                },
            });
            expect(response.ok()).toBeTruthy();
        };
        await add('Into', '2031-01-10T00:00:00Z', '2031-01-15T09:00:00Z');
        await add('Through', '2031-01-10T00:00:00Z', '2031-01-20T00:00:00Z');
        await add('Out of', '2031-01-15T09:00:00Z', '2031-01-20T00:00:00Z');
        await add('Before', '2031-01-10T00:00:00Z', '2031-01-12T00:00:00Z');
        await add('After', end, '2031-01-20T00:00:00Z');

        const names = async (params = {}) => {
            const response = await request.get('/api/todos', {
                params: { range: 'true', start, end, ...params },
            });
            const all = (await response.json()).map((todo) => todo.name);
            return all.filter((name) => name.includes(id)).sort();
        };
        expect(await names()).toEqual([`Into ${id}`]);
        expect(await names({ inProgress: 'true' })).toEqual([
            `Into ${id}`,
            `Out of ${id}`,
            `Through ${id}`,
        ]);

        await request.delete(`/api/list/${list.id}`);
    });

    test('includes subtasks, and tasks with no list', async ({ request }) => {
        const id = uuidv4();
        const dueDate = new Date('2031-01-15T09:00:00.000Z');
        const parent = await createTodo(request, { name: `Parent ${id}`, dueDate });
        await createTodo(request, { name: `Subtask ${id}`, dueDate, parentId: parent.id });

        const response = await request.get('/api/todos', { params: { range: 'true', start, end } });

        const todos = await response.json();
        expect(todos.find((todo) => todo.name === `Parent ${id}`)?.listId).toBeFalsy();
        expect(todos.find((todo) => todo.name === `Subtask ${id}`)?.parentId).toBe(parent.id);

        for (const todo of todos.filter((t) => t.name.includes(id))) {
            await request.delete(`/api/todo/${todo.id}`);
        }
    });

    test('rejects missing, invalid and reversed dates', async ({ request }) => {
        for (const params of [
            { range: 'true' },
            { range: 'true', start },
            { range: 'true', start: 'nope', end },
            { range: 'true', start: end, end: start },
        ]) {
            const response = await request.get('/api/todos', { params });
            expect(response.status()).toBe(400);
        }
    });
});
