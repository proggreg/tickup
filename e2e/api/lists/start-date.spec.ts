import { test, expect } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { createList } from '../helpers/lists';

const startDate = '2031-03-10T00:00:00.000Z';

test('a start date is returned with list todos and can be cleared from that row', async ({
    request,
}) => {
    const id = uuidv4();
    const list = await createList(request, { name: `Start date ${id}` });
    const created = await request.post('/api/todo', {
        data: { name: `Task ${id}`, listId: list.id, status: 'Open', startDate },
    });
    expect(created.ok()).toBeTruthy();

    const listTodos = async () =>
        (await request.get('/api/list/todos', { params: { listId: list.id } })).json();
    const [row] = await listTodos();
    expect(new Date(row.startDate).toISOString()).toBe(startDate);

    // The row also holds the raw start_date column, which must not win over startDate.
    const response = await request.put(`/api/todo/${row.id}`, {
        data: { ...row, startDate: null },
    });
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).startDate).toBeNull();
    expect((await listTodos())[0].startDate).toBeNull();

    await request.delete(`/api/list/${list.id}`);
});
