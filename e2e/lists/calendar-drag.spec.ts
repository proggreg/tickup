import type { Locator, Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';
import { localDayKey } from '../../app/utils/calendar';

// The service worker makes its own requests, which page.route can't intercept.
test.use({ serviceWorkers: 'block' });

const now = new Date();
const dayInMonth = (day: number, hours = 0) =>
    new Date(now.getFullYear(), now.getMonth(), day, hours);
const cell = (page: Page, day: number) =>
    page.locator(`[data-testid="calendar-day"][data-date="${localDayKey(dayInMonth(day))}"]`);

async function drag(page: Page, task: Locator, target: Locator) {
    await task.scrollIntoViewIfNeeded();
    const from = (await task.boundingBox())!;
    const to = (await target.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    // Sortable looks for the drop target every 50ms, so hold there like a person would.
    await page.waitForTimeout(150);
    await page.mouse.up();
}

test.describe('Dragging a task on the calendar', () => {
    let listId: string;
    let todoId: string;
    let name: string;

    test.beforeEach(async ({ listAPI, page, isMobile }) => {
        test.skip(isMobile, 'Dragging is desktop only');
        await deleteLists();
        name = `Drag ${uuidv4().slice(0, 8)}`;
        const list = await listAPI.new({ name: 'Drag list', listType: 'simple' });
        listId = list.id!;
        const response = await page.request.post('/api/todo', {
            data: {
                name,
                listId,
                status: 'Open',
                dueDate: dayInMonth(15, 9),
                color: '#87909e',
                links: [],
                attachments: [],
            },
        });
        todoId = (await response.json()).id;
    });

    async function openListCalendar(page: Page) {
        await page.goto(`/list/${listId}`);
        await page.waitForLoadState('networkidle');
        await page.getByTestId('view-switcher').getByRole('button', { name: 'Calendar' }).click();
    }

    test('moves it to that day on both calendars and keeps the time', async ({ page }) => {
        await openListCalendar(page);
        const saved = page.waitForResponse(
            (r) => r.url().includes(`/api/todo/${todoId}`) && r.request().method() === 'PUT',
        );
        await drag(page, cell(page, 15).getByText(name), cell(page, 17));
        expect((await saved).ok()).toBeTruthy();
        await expect(cell(page, 17).getByText(name)).toBeVisible();

        await openListCalendar(page);
        await expect(cell(page, 17).getByText(name)).toBeVisible();
        await expect(cell(page, 15).getByText(name)).toHaveCount(0);

        await page.goto('/calendar');
        await drag(page, cell(page, 17).getByText(name), cell(page, 9));
        await expect(cell(page, 9).getByText(name)).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.reload();
        await expect(cell(page, 9).getByText(name)).toBeVisible();

        const todo = await (await page.request.get(`/api/todo/${todoId}`)).json();
        expect(new Date(todo.dueDate)).toEqual(dayInMonth(9, 9));
        expect(todo.name).toBe(name);
    });

    test('a task with a start date shows on each day, and moves as a whole', async ({ page }) => {
        const updated = await page.request.put(`/api/todo/${todoId}`, {
            data: { startDate: dayInMonth(13) },
        });
        expect(updated.ok()).toBeTruthy();
        const shownOn = async (days: number[]) => {
            for (let day = 11; day <= 18; day++) {
                await expect(cell(page, day).getByText(name)).toHaveCount(
                    days.includes(day) ? 1 : 0,
                );
            }
        };
        // The list's own calendar, so tasks left by other tests can't fill up a day.
        await openListCalendar(page);
        await expect(cell(page, 15).getByText(name)).toBeVisible();
        await shownOn([13, 14, 15]);

        // Dropped on a day it is already on.
        await drag(page, cell(page, 13).getByText(name), cell(page, 14));
        await expect(cell(page, 16).getByText(name)).toBeVisible();
        await shownOn([14, 15, 16]);
        await page.waitForLoadState('networkidle');
        await openListCalendar(page);
        await expect(cell(page, 16).getByText(name)).toBeVisible();
        await shownOn([14, 15, 16]);

        const todo = await (await page.request.get(`/api/todo/${todoId}`)).json();
        expect(new Date(todo.startDate)).toEqual(dayInMonth(14));
        expect(new Date(todo.dueDate)).toEqual(dayInMonth(16, 9));
    });

    test('works between days in Week', async ({ page }) => {
        const day = (n: number) =>
            page.locator(
                `[data-testid="calendar-day-tasks"][data-date="${localDayKey(dayInMonth(n))}"]`,
            );
        // A day either side of the 15th that is always in the same Monday-to-Sunday week.
        const target = dayInMonth(15).getDay() === 0 ? 14 : 16;
        await page.goto(`/calendar?date=${localDayKey(dayInMonth(15))}&range=week`);

        await drag(page, day(15).getByText(name), day(target));
        await expect(day(target).getByText(name)).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.reload();
        await expect(day(target).getByText(name)).toBeVisible();
        await expect(day(15).getByText('No tasks due')).toBeVisible();
    });

    test('moves it back and says so when saving fails', async ({ page }) => {
        await page.route(`**/api/todo/${todoId}`, (route) =>
            route.request().method() === 'PUT'
                ? route.fulfill({ status: 500, json: {} })
                : route.continue(),
        );
        await openListCalendar(page);
        await drag(page, cell(page, 15).getByText(name), cell(page, 17));

        await expect(page.getByText(`"${name}" couldn't be moved`)).toBeVisible();
        await expect(cell(page, 15).getByText(name)).toBeVisible();
        await expect(cell(page, 17).getByText(name)).toHaveCount(0);
    });

    test('dropping it on the same day saves nothing', async ({ page }) => {
        const writes: string[] = [];
        page.on('request', (r) => {
            if (r.method() === 'PUT') writes.push(r.url());
        });
        await openListCalendar(page);
        await drag(page, cell(page, 15).getByText(name), cell(page, 15));
        await page.waitForTimeout(300);
        expect(writes).toEqual([]);
        await expect(cell(page, 15).getByText(name)).toBeVisible();
    });
});
