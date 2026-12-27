import { describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import TodoDetail from '../../app/components/Todo/Detail.vue';
import TodoActions from '../../app/components/Todo/Actions.vue';
import { useListsStore } from '../../app/stores/lists';

registerEndpoint('/api/github/check', () => false);
registerEndpoint('/api/vercel/check', () => false);

if (!('visualViewport' in window)) {
    Object.assign(window, {
        visualViewport: Object.assign(new EventTarget(), {
            width: window.innerWidth,
            height: window.innerHeight,
            scale: 1,
            offsetLeft: 0,
            offsetTop: 0,
        }),
    });
}

const vuetify = createVuetify();

async function mountDetail(todo: Partial<Task>) {
    useListsStore().currentTodo = {
        id: '1',
        name: 'Chorizo gnocchi bake',
        status: 'Open',
        ...todo,
    } as Task;
    return mountSuspended(TodoDetail, {
        global: { plugins: [vuetify], stubs: { SubtaskItems: true, TodoLinks: true } },
    });
}

describe('Task detail layout', () => {
    it('shows status, priority, type and due date as a row of chips under the title', async () => {
        const wrapper = await mountDetail({ priorityLev: 'high' });
        const chips = wrapper.get('[data-testid="todo-properties"]');
        const status = chips.get('[data-testid="todo-status-chip"]');
        expect(status.text()).toContain('Open');
        expect(status.attributes('aria-label')).toBe('Status: Open');
        expect(chips.get('[data-testid="todo-priority-button"]').text()).toBe('High');
        expect(chips.find('[data-testid="todo-type-chip"]').exists()).toBe(true);
        expect(chips.find('[data-testid="todo-due-chip"]').exists()).toBe(true);
    });

    it('labels an unset priority "Priority" so the chip still reads as a property', async () => {
        const wrapper = await mountDetail({ priorityLev: undefined });
        expect(wrapper.get('[data-testid="todo-priority-button"]').text()).toBe('Priority');
    });

    it('marks an overdue due date on its chip', async () => {
        const wrapper = await mountDetail({ dueDate: new Date('2020-01-01') as unknown as Date });
        expect(wrapper.get('[data-testid="todo-due-chip"]').classes()).toContain(
            'prop-chip--overdue',
        );
    });

    it('shows a past start date without marking it overdue', async () => {
        const wrapper = await mountDetail({ startDate: '2020-01-01T00:00:00.000Z' });
        const chip = wrapper.get('[data-testid="todo-start-chip"]');
        expect(chip.text()).toMatch(/^Start: .*2020$/);
        expect(chip.find('.mdi-alert-circle-outline').exists()).toBe(false);
        expect(wrapper.get('[data-testid="todo-due-chip"]').text()).toBe('Add due date');
    });

    it('has no delete button of its own (it lives in the page actions and the panel header)', async () => {
        const wrapper = await mountDetail({});
        expect(wrapper.text()).not.toContain('Are you sure');
        expect(wrapper.find('.mdi-trash-can-outline').exists()).toBe(false);
    });
});

describe('Task page actions', () => {
    it('deletes the task from the more menu after confirming, then returns to its list', async () => {
        const store = useListsStore();
        store.currentTodo = { id: '9', name: 'Bake', listId: 'L1' } as Task;
        const del = vi.spyOn(store, 'deleteTodo').mockResolvedValue(undefined as never);
        const wrapper = await mountSuspended(TodoActions, {
            global: { plugins: [vuetify] },
            attachTo: document.body,
        });
        const push = vi.spyOn(useRouter(), 'push').mockResolvedValue(undefined as never);

        await wrapper.get('[data-testid="todo-more"]').trigger('click');
        await flushPromises();
        document.querySelector<HTMLElement>('[data-testid="todo-delete"]')!.click();
        await flushPromises();
        expect(del).not.toHaveBeenCalled();

        document.querySelector<HTMLElement>('[data-testid="todo-delete-confirm"]')!.click();
        await flushPromises();
        expect(del).toHaveBeenCalledWith('9');
        expect(push).toHaveBeenCalledWith('/list/L1');
        wrapper.unmount();
    });
});
