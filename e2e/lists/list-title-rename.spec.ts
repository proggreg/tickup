import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';

test.describe('List page title', () => {
    test.beforeEach(async () => {
        await deleteLists();
    });

    test('the full list name is visible next to the view switcher', async ({ listAPI, page }) => {
        const name = `Weekend ${uuidv4().slice(0, 6)}`;
        const list = await listAPI.new({ name, listType: 'simple' });

        await page.goto(`/list/${list.id}`);
        const heading = page.getByRole('heading', { level: 1, name });
        await expect(heading).toBeVisible();
        // Not squeezed into an ellipsis by the List/Table/Board switcher.
        const clipped = await heading
            .locator('.list-title-text')
            .evaluate((el) => el.scrollWidth > el.clientWidth);
        expect(clipped).toBe(false);
    });

    test('renames the list from the page title', async ({ listAPI, page }) => {
        const list = await listAPI.new({ name: `Old ${uuidv4()}`, listType: 'simple' });
        const newName = `Renamed ${uuidv4().slice(0, 6)}`;

        await page.goto(`/list/${list.id}`);
        await page.getByTestId('list-title').click();
        const input = page.getByTestId('list-title-input').locator('input');
        await input.fill(newName);
        const saved = page.waitForResponse(
            (r) => r.url().endsWith(`/api/list/${list.id}`) && r.request().method() === 'PUT',
        );
        await input.press('Enter');

        await expect(page.getByRole('heading', { level: 1, name: newName })).toBeVisible();
        // The new name shows before it is saved, and reloading would cancel the save.
        await saved;
        await page.reload();
        await expect(page.getByRole('heading', { level: 1, name: newName })).toBeVisible();
    });
});
