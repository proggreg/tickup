import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import ListSort from '../../app/components/List/Sort.vue';
import { useListsStore } from '../../app/stores/lists';

const vuetify = createVuetify();

// jsdom has no visualViewport; Vuetify's menu and sheet position against it.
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

async function mountSort(defaultSort?: SortValue, plugin = vuetify) {
    const store = useListsStore();
    store.currentList = {
        id: 'srt',
        name: 'S',
        listType: 'simple',
        todos: [],
        defaultSort,
    } as unknown as List;
    const byPriority = vi.spyOn(store, 'sortByPriority');
    const byOrder = vi.spyOn(store, 'sortByOrder');
    const wrapper = await mountSuspended(ListSort, {
        global: { plugins: [plugin] },
        attachTo: document.body,
    });
    return { wrapper, byPriority, byOrder };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

async function openMenu(wrapper: Awaited<ReturnType<typeof mountSort>>['wrapper']) {
    await wrapper.get('[data-testid="list-sort-chip"]').trigger('click');
    await flushPromises();
    await nextTick();
}

describe('ListSort chip', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    it('reads "Sort" and is not highlighted on the default order', async () => {
        const { wrapper } = await mountSort();
        const chip = wrapper.get('[data-testid="list-sort-chip"]');
        expect(chip.text()).toContain('Sort');
        expect(chip.attributes('aria-label')).toBe('Sort');
        expect(chip.classes()).not.toContain('sort-chip--active');
        wrapper.unmount();
    });

    it('shows the list default sort with a high-first label for priority', async () => {
        const { wrapper, byPriority } = await mountSort('priority');
        const chip = wrapper.get('[data-testid="list-sort-chip"]');
        expect(chip.attributes('aria-label')).toBe('Sorted by Priority, High → Low');
        expect(chip.classes()).toContain('sort-chip--active');
        expect(byPriority).toHaveBeenLastCalledWith('descending');
        wrapper.unmount();
    });

    it('picks a field and an order from the menu, and resets', async () => {
        const { wrapper, byPriority, byOrder } = await mountSort();
        await openMenu(wrapper);
        q('list-sort-option-priority')!.click();
        await flushPromises();
        expect(byPriority).toHaveBeenLastCalledWith('descending');

        await openMenu(wrapper);
        expect(q('list-sort-direction-ascending')!.textContent).toContain('Low → High');
        q('list-sort-direction-ascending')!.click();
        await flushPromises();
        expect(byPriority).toHaveBeenLastCalledWith('ascending');
        expect(wrapper.get('[data-testid="list-sort-chip"]').attributes('aria-label')).toBe(
            'Sorted by Priority, Low → High',
        );

        await openMenu(wrapper);
        q('list-sort-reset')!.click();
        await flushPromises();
        expect(byOrder).toHaveBeenCalled();
        expect(wrapper.get('[data-testid="list-sort-chip"]').attributes('aria-label')).toBe('Sort');
        wrapper.unmount();
    });

    it('has no order options for the default sort', async () => {
        const { wrapper } = await mountSort();
        await openMenu(wrapper);
        expect(q('list-sort-menu')).not.toBeNull();
        expect(q('list-sort-direction-ascending')).toBeNull();
        wrapper.unmount();
    });

    it('opens a bottom sheet with large order buttons on phones', async () => {
        const width = window.innerWidth;
        window.innerWidth = 390;
        const phone = createVuetify();
        try {
            const { wrapper, byPriority } = await mountSort('dueDate', phone);
            expect(wrapper.get('[data-testid="list-sort-chip"]').attributes('aria-label')).toBe(
                'Sorted by Due Date, Soonest first',
            );
            const menus = () => document.querySelectorAll('[data-testid="list-sort-menu"]').length;
            const menusBefore = menus();
            await openMenu(wrapper);
            expect(q('list-sort-sheet')).not.toBeNull();
            expect(menus()).toBe(menusBefore);

            // Picking a field keeps the sheet open so the order can be set too.
            q('list-sort-option-priority')!.click();
            await flushPromises();
            expect(byPriority).toHaveBeenLastCalledWith('descending');
            expect(q('list-sort-direction-ascending')!.getAttribute('role')).toBe('radio');
            expect(q('list-sort-direction-descending')!.getAttribute('aria-checked')).toBe('true');
            wrapper.unmount();
        } finally {
            window.innerWidth = width;
        }
    });
});
