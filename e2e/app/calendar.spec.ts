import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';
import { localDayKey } from '../../app/utils/calendar';

// A far-off month, so tasks left by other tests don't get in the way.
const dueDay = new Date(2031, 4, 14);
const dayKey = localDayKey(dueDay)!;

// The service worker makes its own requests, which page.route can't intercept.
test.use({ serviceWorkers: 'block' });

test.describe('Calendar page', () => {
    let listId: string;
    let id: string;

    async function createTodo(page: Page, name: string, list = listId, dueDate = dueDay) {
        const response = await page.request.post('/api/todo', {
            data: {
                name,
                listId: list,
                status: 'Open',
                dueDate,
                color: '#87909e',
                links: [],
                attachments: [],
            },
        });
        expect(response.ok()).toBeTruthy();
    }

    test.beforeEach(async ({ listAPI }) => {
        await deleteLists();
        id = uuidv4().slice(0, 8);
        const list = await listAPI.new({ name: `First ${id}`, listType: 'simple' });
        listId = list.id!;
    });

    test('shows tasks from every list on the day they are due', async ({ page, listAPI }) => {
        const second = await listAPI.new({ name: `Second ${id}`, listType: 'simple' });
        await createTodo(page, `From first ${id}`);
        await createTodo(page, `From second ${id}`, second.id!);
        await createTodo(page, `Day after ${id}`, listId, new Date(2031, 4, 15));

        await page.goto(`/calendar?date=${dayKey}`);

        const dayTasks = page.getByTestId('calendar-day-tasks');
        await expect(dayTasks.getByText(`From first ${id}`)).toBeVisible();
        await expect(dayTasks.getByText(`From second ${id}`)).toBeVisible();
        await expect(dayTasks.getByText(`Day after ${id}`)).toHaveCount(0);
    });

    test('is linked from the navigation', async ({ page, isMobile }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');
        if (isMobile) await page.getByRole('button', { name: 'Calendar' }).click();
        else await page.getByTestId('nav-bar').getByRole('link', { name: 'Calendar' }).click();

        await expect(page).toHaveURL(/\/calendar$/);
        await expect(page.getByTestId('calendar')).toBeVisible();
    });

    test('Back from a task returns to the same day', async ({ page, isMobile }) => {
        await createTodo(page, `Open me ${id}`);
        await page.goto('/calendar');
        await page.waitForLoadState('networkidle');
        await page.goto('/calendar?date=2031-05-01');
        await page.locator(`[data-date="${dayKey}"]`).click();
        await expect(page).toHaveURL(new RegExp(`date=${dayKey}`));

        const task = page.getByTestId('calendar-day-tasks').getByText(`Open me ${id}`);
        await task.click();
        if (!isMobile) await page.getByRole('button', { name: 'Open full page' }).click();
        await expect(page).toHaveURL(/\/todo\/\d+/);
        await page.goBack();

        await expect(page.getByTestId('calendar-title')).toHaveText('May 2031');
        await expect(task).toBeVisible();
    });

    test('a new task appears without a refresh', async ({ page }) => {
        await page.goto('/calendar');
        await page.waitForLoadState('networkidle');
        await expect(page.getByTestId('calendar')).toBeVisible();

        await page.keyboard.press('t');
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('textbox').first().fill(`Brand new ${id}`);
        await page.keyboard.press('Enter');

        // Tasks without a due date are given today's.
        await expect(
            page.getByTestId('calendar-day-tasks').getByText(`Brand new ${id}`),
        ).toBeVisible();
    });

    test('week and day keep the date, and arrows move by that range', async ({ page }) => {
        await createTodo(page, `On the day ${id}`);
        await createTodo(page, `Same week ${id}`, listId, new Date(2031, 4, 18));
        await page.goto(`/calendar?date=${dayKey}`);
        const range = page.getByTestId('calendar-range');
        const title = page.getByTestId('calendar-title');
        const days = page.getByTestId('calendar-day-tasks');

        await range.getByRole('button', { name: 'week' }).click();
        await expect(days).toHaveCount(7);
        await expect(title).toHaveText(/12\D+18 May 2031/);
        await expect(days.nth(2)).toContainText(`On the day ${id}`);
        await expect(days.nth(6)).toContainText(`Same week ${id}`);

        await range.getByRole('button', { name: 'day' }).click();
        await expect(days).toHaveCount(1);
        await expect(days).toContainText('Wednesday 14 May');
        await expect(days).toContainText(`On the day ${id}`);

        await page.getByRole('button', { name: 'Next day' }).click();
        await expect(days).toContainText('Thursday 15 May');
        await expect(days).toContainText('No tasks due');

        await range.getByRole('button', { name: 'week' }).click();
        await page.getByRole('button', { name: 'Next week' }).click();
        await expect(title).toHaveText(/19\D+25 May 2031/);

        await page.reload();
        await expect(title).toHaveText(/19\D+25 May 2031/);
    });

    test('a task in Day can be opened by keyboard', async ({ page, isMobile }) => {
        await createTodo(page, `Keyboard ${id}`);
        await page.goto(`/calendar?date=${dayKey}&range=day`);
        await page.getByRole('button', { name: `Keyboard ${id}`, exact: true }).press('Enter');

        if (isMobile) await expect(page).toHaveURL(/\/todo\/\d+/);
        else await expect(page.getByRole('button', { name: 'Close panel' })).toBeVisible();
    });

    test('the calendar fits the screen in every range', async ({ page }) => {
        for (const range of ['month', 'week', 'day']) {
            await page.goto(`/calendar?date=${dayKey}&range=${range}`);
            const box = (await page.getByTestId('calendar').boundingBox())!;
            const controls = (await page
                .getByRole('button', { name: `Next ${range}` })
                .boundingBox())!;
            expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
            expect(controls.x + controls.width).toBeLessThanOrEqual(box.x + box.width + 1);
        }
    });

    test('a failed load offers Retry instead of an empty calendar', async ({ page }) => {
        await createTodo(page, `After retry ${id}`);
        const isRange = (url: URL) =>
            url.pathname === '/api/todos' && url.searchParams.has('range');
        await page.route(isRange, (route) => route.fulfill({ status: 500, json: {} }));
        await page.goto(`/calendar?date=${dayKey}`);

        await expect(page.getByTestId('calendar-error')).toBeVisible();
        await expect(page.getByTestId('calendar')).toHaveCount(0);

        await page.unroute(isRange);
        await page.getByRole('button', { name: 'Retry' }).click();
        await expect(
            page.getByTestId('calendar-day-tasks').getByText(`After retry ${id}`),
        ).toBeVisible();
    });
});
