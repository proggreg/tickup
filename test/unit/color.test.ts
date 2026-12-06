import { describe, expect, it } from 'vitest';
import { readableTextOn, statusIcon } from '../../app/utils/color';

describe('readableTextOn', () => {
    it('picks white on dark and mid blues/greens', () => {
        expect(readableTextOn('#005ac2')).toBe('#ffffff');
        expect(readableTextOn('#2f8a5c')).toBe('#ffffff');
        expect(readableTextOn('#000')).toBe('#ffffff');
    });

    it('picks dark text on light or saturated warm colours where white fails', () => {
        // White on this orange is only ~2.9:1.
        expect(readableTextOn('#e07b1f')).toBe('#1b1f23');
        expect(readableTextOn('#ffffff')).toBe('#1b1f23');
        expect(readableTextOn('FFD54F')).toBe('#1b1f23');
    });

    it('falls back to white for values it cannot read', () => {
        expect(readableTextOn('')).toBe('#ffffff');
        expect(readableTextOn('rgb(1, 2, 3)')).toBe('#ffffff');
    });
});

describe('statusIcon', () => {
    it('fills the ring as work progresses', () => {
        expect(statusIcon('Open')).toBe('mdi-circle-outline');
        expect(statusIcon('In Progress')).toBe('mdi-circle-half-full');
        expect(statusIcon('closed')).toBe('mdi-check-circle');
        expect(statusIcon('Done')).toBe('mdi-check-circle');
        expect(statusIcon(null)).toBe('mdi-circle-outline');
    });
});
