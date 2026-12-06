import { test, expect } from '../fixtures/index';
import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

function waitForTodoPut(page: Page) {
    return page.waitForResponse(
        (r) =>
            /\/api\/todo\/\d+$/.test(new URL(r.url()).pathname) && r.request().method() === 'PUT',
    );
}

test.describe('Task types', () => {
    let todoName: string;
    let listId: string | undefined;

    test.beforeEach(async ({ listAPI, page }) => {
        await deleteLists();

        const list = await listAPI.new({ name: `Type List ${uuidv4()}`, listType: 'simple' });
        listId = list.id;
        todoName = `Type Task ${uuidv4()}`;
        const response = await page.request.post('/api/todo', {
            data: {
                name: todoName,
                listId: list.id,
                status: 'Open',
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });
        expect(response.ok()).toBeTruthy();

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');
        await page.getByTestId('todo-title').filter({ hasText: todoName }).click();
        await expect(page.getByTestId('todo-type-button')).toBeVisible();
    });

    test('can pick a built-in type and it shows on the task row', async ({ page, isMobile }) => {
        await page.getByTestId('todo-type-button').click();
        const putPromise = waitForTodoPut(page);
        await page.locator('[data-testid="todo-type-button-option"][data-type="bug"]').click();

        const body: Task = await (await putPromise).json();
        expect(body.type).toBe('bug');
        await expect(page.getByTestId('todo-type-button')).toHaveText(/Bug/);

        // Mobile shows the task on its own page, so the list row is only checked on desktop.
        if (!isMobile) {
            const row = page.locator('.task-row').filter({ hasText: todoName });
            await expect(row.getByTestId('todo-type-icon')).toHaveAttribute('data-type', 'bug');
        }
    });

    test('can create a custom type', async ({ page }) => {
        const customType = `Spike ${uuidv4().slice(0, 8)}`;

        await page.getByTestId('todo-type-button').click();
        const putPromise = waitForTodoPut(page);
        const input = page.getByTestId('todo-type-button-new').locator('input');
        await input.fill(customType);
        await input.press('Enter');

        const body: Task = await (await putPromise).json();
        expect(body.type).toBe(customType);
        await expect(page.getByTestId('todo-type-button')).toHaveText(new RegExp(customType));

        const types = await (await page.request.get('/api/todo/types')).json();
        expect(types).toContain(customType);
    });

    test('offers custom types used on other tasks', async ({ page }) => {
        const customType = `Research ${uuidv4().slice(0, 8)}`;
        const other = await page.request.post('/api/todo', {
            data: {
                name: `Other Task ${uuidv4()}`,
                listId,
                status: 'Open',
                type: customType,
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });
        expect(other.ok()).toBeTruthy();

        await page.getByTestId('todo-type-button').click();
        await expect(
            page.locator(`[data-testid="todo-type-button-option"][data-type="${customType}"]`),
        ).toBeVisible();
    });

    test('can clear the type', async ({ page }) => {
        await page.getByTestId('todo-type-button').click();
        let putPromise = waitForTodoPut(page);
        await page.locator('[data-testid="todo-type-button-option"][data-type="feature"]').click();
        await putPromise;

        await page.getByTestId('todo-type-button').click();
        putPromise = waitForTodoPut(page);
        await page.getByTestId('todo-type-button-none').click();

        const body: Task = await (await putPromise).json();
        expect(body.type).toBeNull();
        await expect(page.getByTestId('todo-type-button')).toHaveText(/None/);
    });
});
