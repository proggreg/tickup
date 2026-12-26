import { test, expect } from '../fixtures/index';
import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

/** Picks a quick option (or Clear) in a date picker and returns the saved task. */
async function pick(page: Page, kind: 'start' | 'due', option: string): Promise<Task> {
    await page.getByTestId(`${kind}-date-trigger`).click();
    const saved = page.waitForResponse(
        (r) =>
            /\/api\/todo\/\d+$/.test(new URL(r.url()).pathname) && r.request().method() === 'PUT',
    );
    await page.getByTestId(`${kind}-date-popover`).getByRole('button', { name: option }).click();
    const response = await saved;
    expect(response.ok()).toBeTruthy();
    return response.json();
}

test.describe('Start date', () => {
    test.beforeEach(async ({ listAPI, page }) => {
        await deleteLists();
        const list = await listAPI.new({ name: `Start List ${uuidv4()}`, listType: 'simple' });
        const response = await page.request.post('/api/todo', {
            data: {
                name: `Start Task ${uuidv4()}`,
                listId: list.id,
                status: 'Open',
                color: '#87909e',
                links: [],
                attachments: [],
            },
        });
        expect(response.ok()).toBeTruthy();
        await page.goto(`/todo/${(await response.json()).id}`);
        await page.waitForLoadState('networkidle');
        await expect(page.getByTestId('start-date-trigger')).toHaveText('Add start date');
    });

    test('survives a reload and can be cleared', async ({ page }) => {
        await pick(page, 'start', 'Tomorrow');
        await page.reload();
        await page.waitForLoadState('networkidle');
        await expect(page.getByTestId('start-date-trigger')).toHaveText('Start: Tomorrow');
        await expect(page.getByTestId('due-date-trigger')).toHaveText('Add due date');

        const cleared = await pick(page, 'start', 'Clear');
        expect(cleared.startDate).toBeNull();
        await expect(page.getByTestId('start-date-trigger')).toHaveText('Add start date');
    });

    test('moves the other date when they would be out of order', async ({ page }) => {
        await pick(page, 'due', 'Today');
        const pushed = await pick(page, 'start', 'Tomorrow');
        expect(pushed.dueDate).toBe(pushed.startDate);
        await expect(page.getByTestId('due-date-trigger')).toHaveText('Tomorrow');

        const pulled = await pick(page, 'due', 'Today');
        expect(pulled.startDate).toBe(pulled.dueDate);
        await expect(page.getByTestId('start-date-trigger')).toHaveText('Start: Today');
    });
});
