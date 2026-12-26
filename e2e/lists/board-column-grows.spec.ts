import { v4 as uuidv4 } from 'uuid';
import { test, expect } from '../fixtures/index';
import { deleteLists } from '../helpers/teardown';

// Regression: board lanes were capped at the viewport height and scrolled
// inside themselves, so long columns looked cut off. Lanes now grow and the
// page scrolls instead.
test.describe('Board column height', () => {
    test.beforeEach(async ({ isMobile }) => {
        test.skip(isMobile, 'View switcher is desktop only');
        await deleteLists();
    });

    test('a long column is not clipped and the page scrolls to its last card', async ({
        listAPI,
        page,
    }) => {
        const list = await listAPI.new({ name: `Board Grow ${uuidv4()}`, listType: 'simple' });
        const names = Array.from({ length: 25 }, (_, i) => `Board card ${i + 1} ${uuidv4()}`);
        for (const name of names) {
            const response = await page.request.post('/api/todo', {
                data: {
                    name,
                    listId: list.id,
                    status: 'Open',
                    color: '#87909e',
                    links: [],
                    attachments: [],
                    edit: false,
                },
            });
            expect(response.ok()).toBeTruthy();
        }

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');
        await page.getByRole('button', { name: 'Board', exact: true }).click();

        const lane = page
            .getByTestId('board-column')
            .filter({ has: page.locator('.status-pill', { hasText: 'Open' }) });
        await expect(lane.locator('.todo-card')).toHaveCount(25);

        // Nothing inside the lane is hidden behind its own scroll area.
        const clipped = await lane.evaluate((el) =>
            [el, ...el.querySelectorAll('*')].some(
                (node) =>
                    node.scrollHeight > node.clientHeight + 1 &&
                    ['auto', 'scroll', 'hidden'].includes(getComputedStyle(node).overflowY),
            ),
        );
        expect(clipped).toBe(false);

        const last = lane.locator('.todo-card').filter({ hasText: names[24]! });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport();
    });
});
