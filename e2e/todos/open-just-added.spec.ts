import { test, expect } from '../fixtures/index';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

test('a task can be opened and edited before it has finished saving', async ({
    listAPI,
    page,
}) => {
    await deleteLists();
    const list = await listAPI.new({ name: `Just added ${uuidv4()}`, listType: 'simple' });
    await page.goto(`/list/${list.id}`);
    await page.waitForLoadState('networkidle');

    // Hold the save back so the task is opened while it still has no id.
    let finishSaving = () => {};
    const held = new Promise<void>(resolve => (finishSaving = resolve));
    await page.route('**/api/todo', async (route) => {
        await held;
        await route.continue();
    });

    const name = `Just added task ${uuidv4()}`;
    const input = page.getByTestId('new-todo-input').locator('input');
    await input.fill(name);
    await input.press('Enter');
    await page.getByTestId('todo-title').filter({ hasText: name }).click();
    finishSaving();

    // Desktop opens the side panel; mobile goes to the task page.
    const title = page
        .getByTestId('todo-detail-title')
        .locator('textarea:not(.v-textarea__sizer)');
    await expect(title).toHaveValue(name);

    const saved = page.waitForResponse(r => r.request().method() === 'PUT');
    await page.getByTestId('todo-priority-button').click();
    await page.getByTestId('todo-priority-high').click();
    const response = await saved;
    expect(new URL(response.url()).pathname).toMatch(/^\/api\/todo\/\d+$/);
    expect(response.status()).toBe(200);
});
