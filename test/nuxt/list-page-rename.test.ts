import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import ListPage from '../../app/pages/list/[id]/index.vue';
import { useListsStore } from '../../app/stores/lists';

const vuetify = createVuetify();

async function mountPage() {
    const store = useListsStore();
    const list = { id: 'rn', name: 'Groceries', listType: 'simple', todos: [] } as unknown as List;
    store.currentList = list;
    store.lists = [{ ...list }];
    vi.spyOn(store, 'getCurrentList').mockResolvedValue(undefined as never);
    const updateList = vi.spyOn(store, 'updateList').mockResolvedValue(undefined as never);
    const wrapper = await mountSuspended(ListPage, { global: { plugins: [vuetify] } });
    await flushPromises();
    return { wrapper, store, updateList };
}

describe('list page title', () => {
    beforeEach(() => vi.restoreAllMocks());

    it('shows the list name as a heading that is also a rename button', async () => {
        const { wrapper } = await mountPage();
        const title = wrapper.get('[data-testid="list-title"]');
        expect(title.text()).toContain('Groceries');
        expect(title.element.tagName).toBe('BUTTON');
        expect(title.element.closest('h1')).not.toBeNull();
    });

    // Regression: renaming before the list had loaded saved to /api/list/undefined
    // and replaced the page with an error.
    it('cannot be renamed until the list has loaded', async () => {
        const store = useListsStore();
        let finishLoading = () => {};
        vi.spyOn(store, 'getCurrentList').mockReturnValue(
            new Promise<void>((resolve) => {
                finishLoading = resolve;
            }) as never,
        );
        const wrapper = await mountSuspended(ListPage, { global: { plugins: [vuetify] } });

        await wrapper.get('[data-testid="list-title"]').trigger('click');
        expect(wrapper.find('[data-testid="list-title-input"]').exists()).toBe(false);

        finishLoading();
        await flushPromises();
        await wrapper.get('[data-testid="list-title"]').trigger('click');
        expect(wrapper.find('[data-testid="list-title-input"]').exists()).toBe(true);
    });

    it('renames the list on Enter/blur and updates the nav entry', async () => {
        const { wrapper, store, updateList } = await mountPage();
        await wrapper.get('[data-testid="list-title"]').trigger('click');
        const input = wrapper.get('[data-testid="list-title-input"] input');
        expect((input.element as HTMLInputElement).value).toBe('Groceries');
        await input.setValue('  Shopping  ');
        await input.trigger('blur');
        await nextTick();
        expect(store.currentList.name).toBe('Shopping');
        expect(store.lists[0].name).toBe('Shopping');
        expect(updateList).toHaveBeenCalledOnce();
        expect(wrapper.find('[data-testid="list-title-input"]').exists()).toBe(false);
        expect(wrapper.get('[data-testid="list-title"]').text()).toContain('Shopping');
    });

    it('does not save on Escape or an empty name', async () => {
        const { wrapper, store, updateList } = await mountPage();
        await wrapper.get('[data-testid="list-title"]').trigger('click');
        let input = wrapper.get('[data-testid="list-title-input"] input');
        await input.setValue('Something else');
        await input.trigger('keydown', { key: 'Escape' });
        expect(wrapper.find('[data-testid="list-title-input"]').exists()).toBe(false);

        await wrapper.get('[data-testid="list-title"]').trigger('click');
        input = wrapper.get('[data-testid="list-title-input"] input');
        await input.setValue('   ');
        await input.trigger('blur');
        expect(store.currentList.name).toBe('Groceries');
        expect(updateList).not.toHaveBeenCalled();
    });
});
