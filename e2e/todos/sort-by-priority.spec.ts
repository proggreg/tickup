import { test, expect } from '../fixtures/index';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

test.describe('Sort list by priority', () => {
    test.beforeEach(async () => {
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

        await page.getByTestId('list-sort-chip').click();
        await page.getByTestId('list-sort-option-priority').click();

        const titles = page.getByTestId('todo-title');
        await expect(titles.first()).toHaveText(highName);
    });

    // Regression: "Default" after "Priority" left the list in priority order,
    // and the direction did not match what the list showed.
    test('Default restores the original order and the order labels match the list', async ({
        listAPI,
        page,
        isMobile,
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
        const chip = page.getByTestId('list-sort-chip');
        await expect(titles.first()).toHaveText(lowName);
        await expect(chip).toHaveAccessibleName('Sort');

        // Priority starts High → Low.
        await chip.click();
        await page.getByTestId('list-sort-option-priority').click();
        await expect(titles.first()).toHaveText(highName);
        await expect(chip).toHaveAccessibleName('Sorted by Priority, High → Low');

        // The phone sheet stays open after picking a field; the desktop menu closes.
        if (!isMobile) await chip.click();
        await page.getByTestId('list-sort-direction-ascending').click();
        await expect(titles.first()).toHaveText(lowName);
        await expect(chip).toHaveAccessibleName('Sorted by Priority, Low → High');

        await chip.click();
        await page.getByTestId('list-sort-direction-descending').click();
        await expect(titles.first()).toHaveText(highName);

        await chip.click();
        await page.getByTestId('list-sort-reset').click();
        await expect(titles.first()).toHaveText(lowName);
        await expect(chip).toHaveAccessibleName('Sort');
    });
});
