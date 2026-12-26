import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import ListTable from '../../app/components/List/Table.vue';
import { useListsStore } from '../../app/stores/lists';

const vuetify = createVuetify();

async function mountTable(todos: Partial<Task>[]) {
    useListsStore().currentList = { id: 'tbl', name: 'L', listType: 'simple', todos } as List;
    const wrapper = await mountSuspended(ListTable, { global: { plugins: [vuetify] } });
    await nextTick(); // collapsed state is read from localStorage on mount
    return wrapper;
}

const group = (wrapper: Awaited<ReturnType<typeof mountTable>>, status: string) =>
    wrapper.get(`[data-testid="table-group"][data-status="${status}"]`);

describe('ListTable', () => {
    beforeEach(() => localStorage.clear());

    it('groups todos by status with a pill, a count and a row per todo', async () => {
        const wrapper = await mountTable([
            { id: '1', name: 'Alpha', status: 'Open' },
            { id: '2', name: 'Beta', status: 'Open' },
            { id: '3', name: 'Gamma', status: 'In Progress' },
        ]);
        const open = group(wrapper, 'Open');
        expect(open.get('.status-pill').text()).toContain('Open');
        expect(open.get('[data-testid="table-group-count"]').text()).toBe('2');
        expect(open.findAll('[data-testid="todo-title"]').map((t) => t.text())).toEqual([
            'Alpha',
            'Beta',
        ]);
        expect(group(wrapper, 'In Progress').findAll('[data-testid="todo-title"]')).toHaveLength(1);
    });

    it('keeps todos whose status is not in the settings in their own group', async () => {
        const wrapper = await mountTable([{ id: '1', name: 'Odd one', status: 'Blocked' }]);
        expect(group(wrapper, 'Blocked').text()).toContain('Odd one');
    });

    it('starts closed groups collapsed and toggles a group', async () => {
        const wrapper = await mountTable([
            { id: '1', name: 'Open one', status: 'Open' },
            { id: '2', name: 'Done one', status: 'Closed' },
        ]);
        const hidden = (status: string) =>
            (group(wrapper, status).get('table').element as HTMLElement).style.display === 'none';
        expect(hidden('Closed')).toBe(true);
        expect(hidden('Open')).toBe(false);
        expect(
            group(wrapper, 'Closed')
                .get('[data-testid="table-group-toggle"]')
                .attributes('aria-expanded'),
        ).toBe('false');

        await group(wrapper, 'Closed').get('[data-testid="table-group-toggle"]').trigger('click');
        expect(hidden('Closed')).toBe(false);

        await group(wrapper, 'Open').get('[data-testid="table-group-toggle"]').trigger('click');
        expect(hidden('Open')).toBe(true);
        expect(JSON.parse(localStorage.getItem('table-collapsed-tbl')!)).toEqual(['Open']);
    });

    it('sorts by name ascending, then descending, then back to list order', async () => {
        const wrapper = await mountTable([
            { id: '1', name: 'banana', status: 'Open' },
            { id: '2', name: 'apple', status: 'Open' },
            { id: '3', name: 'cherry', status: 'Open' },
        ]);
        const names = () =>
            group(wrapper, 'Open')
                .findAll('[data-testid="todo-title"]')
                .map((t) => t.text());
        const nameHeader = () => group(wrapper, 'Open').findAll('th')[1]!;

        await nameHeader().get('button').trigger('click');
        expect(names()).toEqual(['apple', 'banana', 'cherry']);
        expect(nameHeader().attributes('aria-sort')).toBe('ascending');

        await nameHeader().get('button').trigger('click');
        expect(names()).toEqual(['cherry', 'banana', 'apple']);

        await nameHeader().get('button').trigger('click');
        expect(names()).toEqual(['banana', 'apple', 'cherry']);
        expect(nameHeader().attributes('aria-sort')).toBe('none');
    });

    it('opens an input from Add Task in that group', async () => {
        const wrapper = await mountTable([]);
        const add = group(wrapper, 'In Progress').get('[data-testid="table-add-task"]');
        expect(add.attributes('aria-label')).toBe('Add task to In Progress');
        await add.trigger('click');
        expect(
            group(wrapper, 'In Progress').find('[data-testid="table-new-todo-input"]').exists(),
        ).toBe(true);
    });

    it('shows the task type icon next to typed task names', async () => {
        const wrapper = await mountTable([
            { id: '1', name: 'Crash', status: 'Open', type: 'bug' },
            { id: '2', name: 'Plain', status: 'Open' },
        ]);
        const icons = wrapper.findAll('[data-testid="todo-type-icon"]');
        expect(icons).toHaveLength(1);
        expect(icons[0]!.attributes('data-type')).toBe('bug');
    });
});
