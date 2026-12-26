import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';

test.describe('List page header', () => {
    test.beforeEach(async () => {
        await deleteLists();
    });

    test('shows an icon tile before the list name', async ({ listAPI, page }) => {
        const name = `Icon Tile ${uuidv4()}`;
        const list = await listAPI.new({ name, listType: 'simple' });

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');

        const tile = page.getByTestId('list-icon-tile');
        await expect(tile).toBeVisible();
        // A list without its own icon falls back to the generic list icon.
        await expect(tile.locator('.mdi-format-list-bulleted')).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    });
});
