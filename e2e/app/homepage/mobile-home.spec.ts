import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../../fixtures/index';

test.describe('Mobile homepage', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(!isMobile, 'Mobile layout only');
    });

    test('shows count tiles, switches the section on tap, and lists lists with open counts', async ({
        listAPI,
        page,
    }) => {
        const testId = uuidv4();
        const list = await listAPI.new({ name: `Mobile Home ${testId}`, listType: 'simple' });
        const pastDue = new Date();
        pastDue.setDate(pastDue.getDate() - 3);
        const overdueName = `Mobile overdue ${testId}`;
        const response = await page.request.post('/api/todo', {
            data: {
                name: overdueName,
                listId: list.id,
                status: 'Open',
                dueDate: pastDue.toISOString(),
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });
        expect(response.ok()).toBeTruthy();

        await page.goto('/');
        await page.waitForLoadState('networkidle');

        await expect(page.getByRole('heading', { level: 1, name: 'My Tasks' })).toBeVisible();
        for (const key of ['today', 'overdue', 'recent', 'done']) {
            await expect(page.getByTestId(`home-tile-${key}`)).toBeVisible();
        }

        const overdueTile = page.getByTestId('home-tile-overdue');
        await expect(overdueTile.getByTestId('home-tile-count')).not.toHaveText('0');
        await overdueTile.click();
        await expect(overdueTile).toHaveAttribute('aria-pressed', 'true');
        await expect(
            page.getByTestId('home-selected-section').getByRole('heading', { name: 'Overdue' }),
        ).toBeVisible();
        await expect(
            page.getByTestId('home-selected-section').getByText(overdueName),
        ).toBeVisible();

        const listRow = page.getByTestId('home-list-row').filter({ hasText: list.name });
        await expect(listRow.getByTestId('home-list-count')).toHaveText('1');
        await listRow.click();
        await expect(page).toHaveURL(new RegExp(`/list/${list.id}$`));
    });

    test('search and avatar lead to search and account', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByTestId('home-search')).toHaveAttribute('href', '/search');
        await expect(page.getByTestId('home-avatar')).toHaveAttribute('href', '/account');
    });
});
