import { describe, expect, it } from 'vitest';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import MobileNav from '../../app/components/App/Nav/Mobile.vue';

describe('Mobile tab bar', () => {
    it('has Home and Search left of the + button and Calendar and Account right, with no Lists tab', async () => {
        const wrapper = await mountSuspended(MobileNav);
        const sides = wrapper.findAll('.mobile-nav__side');
        expect(sides).toHaveLength(2);
        const labels = (i: number) => sides[i]!.findAll('.mobile-nav__label').map((l) => l.text());
        expect(labels(0)).toEqual(['Home', 'Search']);
        expect(labels(1)).toEqual(['Calendar', 'Account']);
        expect(wrapper.text()).not.toContain('Lists');

        // The + button sits between the two sides.
        const children = wrapper.get('nav').element.children;
        expect(children[1]!.classList.contains('mobile-nav__fab-wrap')).toBe(true);
    });
});
