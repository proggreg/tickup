import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import BoardColumn from '../../app/components/Board/Column.vue';
import { useListsStore } from '../../app/stores/lists';

async function mount(props: { collapsed?: boolean; status?: Status } = {}) {
    const listsStore = useListsStore();
    listsStore.currentList = {
        id: '1',
        name: 'Personal',
        listType: 'simple',
        todos: [
            { id: 'a', name: 'Write tests', status: 'Open', type: 'bug' },
            { id: 'b', name: 'Ship it', status: 'Open' },
            { id: 'c', name: 'Started', status: 'In Progress' },
        ],
    } as List;
    return mountSuspended(BoardColumn, {
        props: { status: { name: 'Open', color: '#005ac2' }, ...props },
        global: { plugins: [createVuetify()] },
    });
}

describe('BoardColumn', () => {
    it('shows a status pill, the count and one card per todo in that status', async () => {
        const wrapper = await mount();
        expect(wrapper.get('.status-pill').text()).toContain('Open');
        expect(wrapper.get('[data-testid="board-column-count"]').text()).toBe('2');
        expect(wrapper.findAll('.todo-card').map((c) => c.text())).toEqual([
            expect.stringContaining('Write tests'),
            expect.stringContaining('Ship it'),
        ]);
    });

    it('gives the pill readable text for its colour', async () => {
        const wrapper = await mount({ status: { name: 'In Progress', color: '#e07b1f' } });
        const style = wrapper.get('.status-pill').attributes('style');
        expect(style).toMatch(/color: (#1b1f23|rgb\(27, 31, 35\))/);
    });

    it('shows a Create task button when the column is empty', async () => {
        const wrapper = await mount({ status: { name: 'Closed', color: '#2f8a5c' } });
        expect(wrapper.findAll('.todo-card')).toHaveLength(0);
        await wrapper.get('[data-testid="board-create-task"]').trigger('click');
        expect(wrapper.find('textarea').exists()).toBe(true);
    });

    it('collapses to a strip without cards and asks to toggle', async () => {
        const wrapper = await mount({ collapsed: true });
        expect(wrapper.findAll('.todo-card')).toHaveLength(0);
        expect(wrapper.get('[data-testid="board-column-count"]').text()).toBe('2');
        const toggle = wrapper.get('[data-testid="board-column-toggle"]');
        expect(toggle.attributes('aria-label')).toBe('Expand Open');
        await toggle.trigger('click');
        expect(wrapper.emitted('toggleCollapse')).toHaveLength(1);
    });

    it('shows the task type icon on cards that have a type', async () => {
        const wrapper = await mount();
        const icons = wrapper.findAll('[data-testid="todo-type-icon"]');
        expect(icons).toHaveLength(1);
        expect(icons[0]!.attributes('data-type')).toBe('bug');
    });
});
