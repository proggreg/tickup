import { test, expect } from '../../fixtures/index';
import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../../helpers/teardown';

async function openDialog(page: Page, isMobile: boolean) {
    if (isMobile) await page.getByTestId('mobile-new-todo-fab').click();
    else await page.keyboard.press('t');
    await expect(page.getByTestId('dialog-title')).toHaveText('New Task');
}

// The home page has its own due date chip, so look only inside the dialog.
const chip = (page: Page, kind: 'start' | 'due') =>
    page.getByRole('dialog').getByTestId(`${kind}-date-trigger`);

async function pick(page: Page, kind: 'start' | 'due', option: string) {
    await chip(page, kind).click();
    await page.getByTestId(`${kind}-date-popover`).getByRole('button', { name: option }).click();
}

test.describe('Start date in the new task dialog', () => {
    test.beforeEach(async ({ page, isMobile }) => {
        await deleteLists();
        await page.goto('/');
        await page.waitForLoadState('networkidle');
        await openDialog(page, isMobile);
    });

    test('is saved, sets the default due date, and is empty for the next task', async ({
        page,
        isMobile,
    }) => {
        await page
            .getByRole('dialog')
            .getByTestId('new-todo-input')
            .locator('input')
            .fill(`Start dialog ${uuidv4()}`);
        await pick(page, 'start', 'Tomorrow');
        await expect(chip(page, 'start')).toHaveText('Start: Tomorrow');

        const saved = page.waitForResponse('**/api/todo');
        await page.getByTestId('create-todo-button').click();
        const response = await saved;
        expect(response.ok()).toBeTruthy();
        const created: Task = await response.json();

        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        expect(new Date(created.startDate!).toDateString()).toBe(tomorrow.toDateString());
        expect(created.dueDate).toBe(created.startDate);

        await expect(page.getByTestId('dialog-title')).toBeHidden();
        await openDialog(page, isMobile);
        await expect(chip(page, 'start')).toHaveText('');
    });

    test('moves the other date when they would be out of order', async ({ page }) => {
        await pick(page, 'due', 'Today');
        await pick(page, 'start', 'Tomorrow');
        await expect(chip(page, 'due')).toHaveText('Tomorrow');

        await pick(page, 'due', 'Today');
        await expect(chip(page, 'start')).toHaveText('Start: Today');

        await pick(page, 'start', 'Clear');
        await expect(chip(page, 'start')).toHaveText('');
        await expect(chip(page, 'due')).toHaveText('Today');
    });
});
