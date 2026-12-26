import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';

// Regression: the sort chip only shows in List view and its label changes
// width, which pushed the List/Table/Board/Calendar switcher around (most on phones).
test.describe('List page view switcher', () => {
    test.beforeEach(async () => {
        await deleteLists();
    });

    test('stays in place across views and sort changes', async ({ listAPI, page }) => {
        const list = await listAPI.new({ name: `Switcher ${uuidv4()}`, listType: 'simple' });
        await page.goto(`/list/${list.id}`);

        const switcher = page.getByTestId('view-switcher');
        await expect(page.getByTestId('list-sort-chip')).toBeVisible();
        // The header grows when the name and web fonts load, so measure after both.
        await expect(page.getByTestId('list-title')).toContainText(list.name);
        await page.evaluate(() => document.fonts.ready);
        const box = async () => {
            const b = await switcher.boundingBox();
            return { x: Math.round(b!.x), y: Math.round(b!.y) };
        };
        const start = await box();

        await switcher.getByRole('button', { name: 'Board' }).click();
        await expect(page.getByTestId('list-sort-chip')).toHaveCount(0);
        expect(await box()).toEqual(start);

        await switcher.getByRole('button', { name: 'Table' }).click();
        expect(await box()).toEqual(start);

        await switcher.getByRole('button', { name: 'Calendar' }).click();
        await expect(page.getByTestId('calendar')).toBeVisible();
        expect(await box()).toEqual(start);

        await switcher.getByRole('button', { name: 'List' }).click();
        await page.getByTestId('list-sort-chip').click();
        await page.getByTestId('list-sort-option-dueDate').click();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('list-sort-chip')).toContainText('Due Date');
        expect(await box()).toEqual(start);
    });
});
