import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';
import { localDayKey } from '../../app/utils/calendar';

// Mid-month, so the day is always in the visible grid and next month has it too.
const now = new Date();
const dueDay = new Date(now.getFullYear(), now.getMonth(), 15);

test.describe('List calendar view', () => {
    let listId: string;
    let id: string;

    async function createTodo(page: Page, name: string, dueDate?: Date, status = 'Open') {
        const response = await page.request.post('/api/todo', {
            data: { name, listId, status, dueDate, color: '#87909e', links: [], attachments: [] },
        });
        expect(response.ok()).toBeTruthy();
    }

    async function openCalendar(page: Page) {
        await page.goto(`/list/${listId}`);
        await page.waitForLoadState('networkidle');
        await page.getByTestId('view-switcher').getByRole('button', { name: 'Calendar' }).click();
        await expect(page.getByTestId('calendar')).toBeVisible();
    }

    const cell = (page: Page, day: Date) =>
        page.locator(`[data-testid="calendar-day"][data-date="${localDayKey(day)}"]`);

    test.beforeEach(async ({ listAPI }) => {
        await deleteLists();
        id = uuidv4().slice(0, 8);
        const list = await listAPI.new({ name: `Calendar ${id}`, listType: 'simple' });
        listId = list.id!;
    });

    test('selecting a day lists every task due that day', async ({ page, isMobile }) => {
        // Local midnight is what the due date picker stores.
        await createTodo(page, `Closed ${id}`, dueDay, 'Closed');
        for (const n of [1, 2, 3, 4]) await createTodo(page, `Task ${n} ${id}`, dueDay);
        await createTodo(page, `Undated ${id}`);
        await openCalendar(page);

        const day = cell(page, dueDay);
        const dayTasks = page.getByTestId('calendar-day-tasks');

        if (isMobile) {
            await expect(day.getByTestId('calendar-day-count')).toHaveText('5');
            await expect(day.getByTestId('calendar-task').first()).toBeHidden();
            await day.click();
        } else {
            // Open tasks come first, so the closed one is among those hidden.
            await expect(day.getByTestId('calendar-task')).toHaveCount(3);
            await expect(day).not.toContainText('Closed');
            await day.getByRole('button', { name: '+2 more' }).click();
            await expect(day.getByTestId('calendar-task')).toHaveCount(5);
            await expect(day).toContainText(`Closed ${id}`);
            await day.getByRole('button', { name: 'Show less' }).click();
            await expect(day.getByTestId('calendar-task')).toHaveCount(3);
        }

        await expect(dayTasks.getByTestId('todo-title')).toHaveCount(5);
        await expect(dayTasks).toContainText(`Closed ${id}`);
        await expect(page.getByTestId('calendar')).not.toContainText(`Undated ${id}`);
    });

    test('opens a task the way the list view does', async ({ page, isMobile }) => {
        await createTodo(page, `Open me ${id}`, dueDay);
        await openCalendar(page);

        if (isMobile) {
            await cell(page, dueDay).click();
            await page.getByTestId('calendar-day-tasks').getByText(`Open me ${id}`).click();
            await expect(page).toHaveURL(/\/todo\/\d+/);
        } else {
            await page.setViewportSize({ width: 1440, height: 900 });
            await cell(page, dueDay).getByTestId('calendar-task').click();
            await expect(
                page.getByTestId('todo-detail-title').locator('textarea').first(),
            ).toHaveValue(`Open me ${id}`);
            await expect(page.getByTestId('calendar')).toBeVisible();
        }
    });

    test('marks open tasks from past days as overdue', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Phones show a count instead of task names');
        const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        await createTodo(page, `Late ${id}`, yesterday);
        await createTodo(page, `Finished ${id}`, yesterday, 'Closed');
        await createTodo(page, `Due today ${id}`, now);
        await openCalendar(page);

        // Yesterday can be in the previous month's grid.
        if (!(await cell(page, yesterday).isVisible())) {
            await page.getByRole('button', { name: 'Previous month' }).click();
        }
        await expect(page.getByRole('button', { name: `Overdue Late ${id}` })).toBeVisible();
        await expect(page.getByRole('img', { name: 'Overdue' })).toHaveCount(1);
    });

    test('starts on today and moves between months', async ({ page }) => {
        await openCalendar(page);
        const title = page.getByTestId('calendar-title');
        const monthName = (offset: number) =>
            new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString('en-GB', {
                month: 'long',
                year: 'numeric',
            });

        await expect(title).toHaveText(monthName(0));
        await expect(cell(page, now).getByRole('button').first()).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        await expect(page.getByTestId('calendar-day-tasks')).toContainText('No tasks due');

        await page.getByRole('button', { name: 'Next month' }).click();
        await expect(title).toHaveText(monthName(1));
        await page.getByRole('button', { name: 'Previous month' }).click();
        await page.getByRole('button', { name: 'Previous month' }).click();
        await expect(title).toHaveText(monthName(-1));
        await page.getByRole('button', { name: 'Today' }).click();
        await expect(title).toHaveText(monthName(0));
    });

    test('can be the default view of a list', async ({ page, isMobile }) => {
        test.skip(isMobile, 'List settings layout is desktop only');
        await page.goto(`/list/${listId}/settings`);
        await page.waitForLoadState('networkidle');
        await page
            .getByTestId('list-default-view-select')
            .getByRole('button', { name: 'Calendar' })
            .click();
        const saved = page.waitForResponse(
            (r) => r.url().includes(`/api/list/${listId}`) && r.request().method() === 'PUT',
        );
        await page.getByRole('button', { name: 'Save changes' }).click();
        await saved;

        await page.goto(`/list/${listId}`);
        await expect(page.getByTestId('calendar')).toBeVisible();
    });

    test('fits the screen width', async ({ page }) => {
        await openCalendar(page);
        for (const target of ['view-switcher', 'calendar']) {
            const box = await page.getByTestId(target).boundingBox();
            expect(box!.x).toBeGreaterThanOrEqual(0);
            expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        }
    });
});
