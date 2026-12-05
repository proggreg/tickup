import { test, expect } from '../fixtures/index';
import { v4 as uuidv4 } from 'uuid';
import { deleteLists } from '../helpers/teardown';

test.describe('Tapping a task row on mobile', () => {
    test.beforeEach(async () => {
        await deleteLists();
    });

    test('opens the todo detail page instead of a 404', async ({ listAPI, page, isMobile }) => {
        test.skip(!isMobile, 'Desktop opens the side panel instead of navigating');

        const list = await listAPI.new({
            name: `Mobile Row Nav ${uuidv4()}`,
            listType: 'simple',
        });

        const todoName = `Mobile Todo ${uuidv4()}`;
        const response = await page.request.post('/api/todo', {
            data: {
                name: todoName,
                listId: list.id,
                status: 'Open',
                color: '#87909e',
                links: [],
                attachments: [],
                edit: false,
            },
        });
        expect(response.ok()).toBeTruthy();

        await page.goto(`/list/${list.id}`);
        await page.waitForLoadState('networkidle');

        await page.getByTestId('todo-title').filter({ hasText: todoName }).click();

        await page.waitForURL(/\/todo\/\d+$/);
        await expect(page.getByText('Page not found')).toHaveCount(0);
        const titleField = page
            .getByTestId('todo-detail-title')
            .locator('textarea:not(.v-textarea__sizer)');
        await expect(titleField).toHaveValue(todoName);
    });
});
