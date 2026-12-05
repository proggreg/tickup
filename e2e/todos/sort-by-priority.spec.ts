import { test, expect } from '../fixtures/index';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

test.describe('Sort list by priority', () => {
    test.beforeEach(async ({ page }) => {
        await deleteLists();
    });

    test('sorting by priority puts high-priority todos first', async ({ listAPI, page }) => {
        const list = await listAPI.new({
            name: `Sort Priority List ${uuidv4()}`,
            listType: 'simple',
        });

        const lowName = `Low ${uuidv4()}`;
        const highName = `High ${uuidv4()}`;

        await page.request.post('/api/todo', {
            data: {
                name: lowName,
                listId: list.id,
                status: 'Open',
                priorityLev: 'low',
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });
        await page.request.post('/api/todo', {
            data: {
                name: highName,
                listId: list.id,
                status: 'Open',
                priorityLev: 'high',
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');

        await page.getByTestId('list-sort-select').click();
        await page.getByRole('option', { name: 'Priority' }).click();

        const titles = page.getByTestId('todo-title');
        await expect(titles.first()).toHaveText(highName);
    });

    // Regression: "Default" after "Priority" left the list in priority order,
    // and the direction arrow pointed down while the sort was ascending.
    test('Default restores the original order and the arrow matches the direction', async ({
        listAPI,
        page,
    }) => {
        const list = await listAPI.new({
            name: `Sort Default List ${uuidv4()}`,
            listType: 'simple',
        });

        const lowName = `Low ${uuidv4()}`;
        const highName = `High ${uuidv4()}`;
        for (const [name, priorityLev] of [
            [lowName, 'low'],
            [highName, 'high'],
        ]) {
            await page.request.post('/api/todo', {
                data: {
                    name,
                    listId: list.id,
                    status: 'Open',
                    priorityLev,
                    color: '#87909e',
                    links: [],
                    attachments: [],
                    edit: false,
                },
            });
        }

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');

        const titles = page.getByTestId('todo-title');
        await expect(titles.first()).toHaveText(lowName);

        const direction = page.getByTestId('list-sort-direction');
        await expect(direction).toHaveAttribute('aria-label', 'Sort ascending');
        await expect(direction.locator('.mdi-arrow-up')).toHaveCount(1);
        await direction.click();
        await expect(direction).toHaveAttribute('aria-label', 'Sort descending');
        await expect(direction.locator('.mdi-arrow-down')).toHaveCount(1);
        await direction.click();

        await page.getByTestId('list-sort-select').click();
        await page.getByRole('option', { name: 'Priority' }).click();
        await expect(titles.first()).toHaveText(highName);

        // Regression: the up arrow sorted high to low. Priority starts descending
        // (down arrow, high first); up must mean low first.
        await expect(direction).toHaveAttribute('aria-label', 'Sort descending');
        await expect(direction.locator('.mdi-arrow-down')).toHaveCount(1);
        await direction.click();
        await expect(direction.locator('.mdi-arrow-up')).toHaveCount(1);
        await expect(titles.first()).toHaveText(lowName);
        await direction.click();
        await expect(titles.first()).toHaveText(highName);

        await page.getByTestId('list-sort-select').click();
        await page.getByRole('option', { name: 'Default' }).click();
        await expect(titles.first()).toHaveText(lowName);
    });
});
