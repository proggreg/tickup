import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import HomePageColumn from '../../app/components/HomePage/Column.vue';

const mount = (props: Record<string, unknown>, slots: Record<string, string> = {}) =>
    mountSuspended(HomePageColumn, {
        props: { title: 'Overdue', icon: 'mdi-clock-alert-outline', color: 'error', ...props },
        slots,
        global: { plugins: [createVuetify()] },
    });

describe('HomePageColumn', () => {
    it('renders a labelled section with a heading and its content', async () => {
        const wrapper = await mount({}, { default: '<p>row</p>' });
        const section = wrapper.get('section');
        expect(section.attributes('aria-label')).toBe('Overdue');
        expect(wrapper.get('h2').text()).toBe('Overdue');
        expect(wrapper.get('.col-body').text()).toBe('row');
    });

    it('shows the count pill only when there is something to count', async () => {
        expect((await mount({ count: 0 })).find('[data-testid="column-count"]').exists()).toBe(
            false,
        );
        expect((await mount({ count: 4 })).get('[data-testid="column-count"]').text()).toBe('4');
    });

    it('puts the top slot between the header and the body', async () => {
        const wrapper = await mount({}, { top: '<input data-testid="quick-add">', default: 'x' });
        const html = wrapper.html();
        expect(html.indexOf('quick-add')).toBeGreaterThan(html.indexOf('<h2'));
        expect(html.indexOf('quick-add')).toBeLessThan(html.indexOf('col-body'));
    });

    it('takes its accent from the theme colour', async () => {
        const style = (await mount({ color: 'success' })).get('section').attributes('style');
        expect(style).toContain('var(--v-theme-success)');
    });
});
