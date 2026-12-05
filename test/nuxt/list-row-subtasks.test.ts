import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createPinia, setActivePinia } from 'pinia';
import { createVuetify } from 'vuetify';
import ListRow from '../../app/components/List/Row.vue';
import { useListsStore } from '../../app/stores/lists';

const parent: Task = {
    id: '1',
    name: 'Parent task',
    status: 'Open',
    subtasks: [
        { id: '2', name: 'First subtask', status: 'Closed', parentId: '1' },
        { id: '3', name: 'Second subtask', status: 'Open', parentId: '1' },
    ],
};

async function mountRow(task: Task) {
    setActivePinia(createPinia());
    return mountSuspended(ListRow, {
        props: { task },
        global: { plugins: [createVuetify()] },
    });
}

describe('ListRow subtask grouping', () => {
    it('renders subtasks nested beneath the parent row, not as top-level rows', async () => {
        const wrapper = await mountRow(structuredClone(parent));

        const topLevel = wrapper.findAll('[data-testid="task-row"][data-depth="0"]');
        expect(topLevel).toHaveLength(1);
        expect(topLevel[0]!.text()).toContain('Parent task');

        const group = wrapper.get('[data-testid="subtask-group"]');
        const nested = group.findAll('[data-testid="task-row"][data-depth="1"]');
        expect(nested.map((r) => r.get('[data-testid="subtask-title"]').text())).toEqual([
            'First subtask',
            'Second subtask',
        ]);
        expect(wrapper.get('[data-testid="subtask-count"]').text()).toBe('1/2');
    });

    it('collapses and expands the subtask group', async () => {
        const wrapper = await mountRow(structuredClone(parent));

        await wrapper.get('[data-testid="subtasks-toggle"]').trigger('click');
        expect(wrapper.find('[data-testid="subtask-group"]').exists()).toBe(false);

        await wrapper.get('[data-testid="subtasks-toggle"]').trigger('click');
        expect(wrapper.find('[data-testid="subtask-group"]').exists()).toBe(true);
    });

    it('shows no toggle or count for a task without subtasks', async () => {
        const wrapper = await mountRow({ id: '9', name: 'Lonely', status: 'Open' });
        expect(wrapper.find('[data-testid="subtasks-toggle"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="subtask-count"]').exists()).toBe(false);
    });
});

describe('groupUnderParent', () => {
    it('moves a linked task out of the top level and under its parent', () => {
        setActivePinia(createPinia());
        const store = useListsStore();
        store.currentList = {
            name: 'L',
            listType: 'simple',
            todos: [
                { id: '1', name: 'Parent', subtasks: [] },
                { id: '5', name: 'Becomes a subtask' },
            ],
        };

        store.groupUnderParent({ id: '5', name: 'Becomes a subtask' }, '1');

        expect(store.currentList.todos!.map((t) => t.id)).toEqual(['1']);
        expect(store.currentList.todos![0]!.subtasks!.map((t) => t.id)).toEqual(['5']);
    });
});
