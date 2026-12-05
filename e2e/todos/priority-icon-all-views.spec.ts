import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';

async function createTodo(
    page: Page,
    listId: string,
    name: string,
    priorityLev: string,
    dueDate?: string,
) {
    const response = await page.request.post('/api/todo', {
        data: {
            name,
            listId,
            status: 'Open',
            priorityLev,
            dueDate,
            color: '#87909e',
            links: [],
            attachments: [],
            edit: false,
        },
    });
    expect(response.ok()).toBeTruthy();
}

test.describe('Priority icon across task views', () => {
    let listId: string;
    let highName: string;
    let lowName: string;
    let noneName: string;

    test.beforeEach(async ({ listAPI, page, isMobile }) => {
        test.skip(isMobile, 'View switcher is desktop only');
        await deleteLists();

        const id = uuidv4();
        const list = await listAPI.new({ name: `Priority Views ${id}`, listType: 'simple' });
        listId = list.id;
        highName = `High ${id}`;
        lowName = `Low ${id}`;
        noneName = `None ${id}`;

        await createTodo(page, listId, highName, 'high', new Date().toISOString());
        await createTodo(page, listId, lowName, 'low');
        await createTodo(page, listId, noneName, '');
    });

    async function openView(page: Page, label: 'Table' | 'Board') {
        await page.goto(`/list/${listId}`);
        await page.waitForLoadState('networkidle');
        await page.getByRole('button', { name: label }).click();
    }

    test('Table view shows priority next to the title', async ({ page }) => {
        await openView(page, 'Table');

        const row = (name: string) => page.locator('tr').filter({ hasText: name });

        await expect(row(highName).getByTestId('todo-priority-icon')).toHaveAttribute(
            'data-priority',
            'high',
        );
        await expect(row(lowName).getByTestId('todo-priority-icon')).toHaveAttribute(
            'data-priority',
            'low',
        );
        await expect(row(noneName).getByTestId('todo-priority-icon')).toHaveCount(0);
    });

    test('Board view uses the shared priority icon', async ({ page }) => {
        await openView(page, 'Board');

        const card = (name: string) => page.locator('.todo-card').filter({ hasText: name });

        await expect(card(highName).getByTestId('todo-priority-icon')).toHaveAttribute(
            'data-priority',
            'high',
        );
        await expect(card(lowName).getByTestId('todo-priority-icon')).toHaveAttribute(
            'data-priority',
            'low',
        );
        await expect(card(noneName).getByTestId('todo-priority-icon')).toHaveCount(0);
    });

    test('Search results show priority', async ({ page }) => {
        await page.goto('/search');
        await page.waitForLoadState('networkidle');
        await page.getByTestId('mobile-search-input').locator('input').fill(highName);

        const result = page.locator('.v-list-item').filter({ hasText: highName });
        await expect(result.getByTestId('todo-priority-icon').first()).toHaveAttribute(
            'data-priority',
            'high',
        );
    });

    test('My Work Today and Recent show priority', async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');

        const today = page.locator('.v-list-item').filter({ hasText: highName });
        await today.first().scrollIntoViewIfNeeded();
        await expect(today.getByTestId('todo-priority-icon').first()).toHaveAttribute(
            'data-priority',
            'high',
        );

        const recentLow = page.locator('.todo-cell-text').filter({ hasText: lowName });
        await expect(recentLow.getByTestId('todo-priority-icon')).toHaveAttribute(
            'data-priority',
            'low',
        );
    });
});
