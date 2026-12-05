import type { Page } from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../../fixtures/index';
import { deleteLists } from '../../helpers/teardown';

async function createTodo(page: Page, data: Partial<Task>) {
    const response = await page.request.post('/api/todo', {
        data: {
            status: 'Open',
            color: '#87909e',
            links: [],
            attachments: [],
            edit: false,
            ...data,
        },
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as Task;
}

// Regression: subtasks that share the parent's list were listed as top-level tasks
// in the List, Table and Board views instead of being grouped under their parent.
test.describe('Subtasks are grouped under their parent task', () => {
    let listId: string;
    let parentName: string;
    let subtaskName: string;
    let otherName: string;

    test.beforeEach(async ({ listAPI, page, isMobile }) => {
        test.skip(isMobile, 'View switcher is desktop only');
        await deleteLists();

        const id = uuidv4();
        const list = await listAPI.new({ name: `Grouped Subtasks ${id}`, listType: 'simple' });
        listId = list.id!;
        parentName = `Parent ${id}`;
        subtaskName = `Child ${id}`;
        otherName = `Other ${id}`;

        const parent = await createTodo(page, { name: parentName, listId });
        // A subtask stored in the same list as its parent (as the MCP create_todo tool does)
        await createTodo(page, { name: subtaskName, listId, parentId: parent.id });
        // A subtask made in the task panel has no list of its own
        await createTodo(page, { name: `Panel ${subtaskName}`, parentId: parent.id });
        await createTodo(page, { name: otherName, listId });
    });

    async function openView(page: Page, label: 'List' | 'Table' | 'Board') {
        await page.goto(`/list/${listId}`);
        await page.waitForLoadState('networkidle');
        await page.getByRole('button', { name: label, exact: true }).click();
    }

    test('API returns only top-level tasks, each with its subtasks', async ({ page }) => {
        const response = await page.request.get(`/api/list/${listId}`);
        const list = (await response.json()) as List;

        const names = list.todos!.map((t) => t.name).sort();
        expect(names).toEqual([otherName, parentName].sort());

        const parent = list.todos!.find((t) => t.name === parentName)!;
        expect(parent.subtasks!.map((s) => s.name).sort()).toEqual(
            [subtaskName, `Panel ${subtaskName}`].sort(),
        );
    });

    test('List view shows subtasks nested under the parent, not as top-level rows', async ({
        page,
    }) => {
        await openView(page, 'List');

        const topLevel = page.locator('[data-testid="task-row"][data-depth="0"]');
        await expect(topLevel).toHaveCount(2);
        await expect(topLevel.filter({ hasText: subtaskName })).toHaveCount(0);

        const parentRow = topLevel.filter({ hasText: parentName });
        await expect(parentRow.getByTestId('subtask-count')).toHaveText('0/2');

        const group = page.getByTestId('subtask-group');
        await expect(
            group.getByTestId('subtask-title').filter({ hasText: subtaskName }),
        ).toHaveCount(2);

        // Collapsing the parent hides its subtasks
        await parentRow.getByTestId('subtasks-toggle').click();
        await expect(page.getByTestId('subtask-title')).toHaveCount(0);
    });

    test('Table view shows subtasks indented under the parent row', async ({ page }) => {
        await openView(page, 'Table');

        await expect(page.getByTestId('todo-title').filter({ hasText: subtaskName })).toHaveCount(
            0,
        );

        const rows = page.locator('tr[data-depth]');
        const parentIndex = await rows.evaluateAll(
            (els, name) => els.findIndex((el) => el.textContent?.includes(name)),
            parentName,
        );
        expect(parentIndex).toBeGreaterThanOrEqual(0);
        await expect(rows.nth(parentIndex)).toHaveAttribute('data-depth', '0');
        await expect(rows.nth(parentIndex + 1)).toHaveAttribute('data-depth', '1');
        await expect(rows.nth(parentIndex + 2)).toHaveAttribute('data-depth', '1');
    });

    test('Board view shows no card for a subtask', async ({ page }) => {
        await openView(page, 'Board');

        const cards = page.locator('.todo-card');
        await expect(cards.filter({ hasText: parentName })).toHaveCount(1);
        await expect(cards.filter({ hasText: otherName })).toHaveCount(1);
        await expect(cards.filter({ hasText: subtaskName })).toHaveCount(0);
        await expect(cards.filter({ hasText: parentName })).toContainText('0/2');
    });
});
