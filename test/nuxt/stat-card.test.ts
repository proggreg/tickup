import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createVuetify } from 'vuetify';
import StatCard from '../../app/components/App/StatCard.vue';

const mount = (props: Record<string, unknown>) =>
    mountSuspended(StatCard, {
        props: { value: 3, label: 'Overdue', icon: 'mdi-clock-alert-outline', ...props },
        global: { plugins: [createVuetify()] },
    });

describe('AppStatCard', () => {
    it('renders the value, label and icon', async () => {
        const wrapper = await mount({});
        expect(wrapper.get('[data-testid="stat-value"]').text()).toBe('3');
        expect(wrapper.text()).toContain('Overdue');
        expect(wrapper.find('.mdi-clock-alert-outline').exists()).toBe(true);
    });

    it('takes its accent from the theme colour, not a hardcoded hex', async () => {
        const wrapper = await mount({ color: 'error' });
        const bar = wrapper.get('[data-testid="stat-card"]').attributes('style');
        expect(bar).toContain('var(--v-theme-error)');
        expect(bar).not.toMatch(/#[0-9a-f]{6}/i);
    });

    it('mixes the accent towards the text colour when deep', async () => {
        const wrapper = await mount({ color: 'primary', deep: true });
        const bar = wrapper.get('[data-testid="stat-card"]').attributes('style');
        expect(bar).toContain('color-mix');
        expect(bar).toContain('var(--v-theme-on-surface)');
    });

    it('is a plain card by default and a link when given `to`', async () => {
        const plain = await mount({});
        expect(plain.get('[data-testid="stat-card"]').element.tagName).toBe('DIV');

        const linked = await mount({ to: '/search' });
        const card = linked.get('[data-testid="stat-card"]');
        expect(card.element.tagName).toBe('A');
        expect(card.attributes('href')).toBe('/search');
    });
});
