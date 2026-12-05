import { describe, it, expect } from 'vitest';
import { resolveDayRange } from '../../../server/utils/dayRange';
import { localDayRange } from '../../../app/stores/helpers';

describe('resolveDayRange', () => {
    it('uses client-supplied local day bounds (task 3720)', () => {
        const range = resolveDayRange({
            start: '2020-01-14T23:00:00.000Z',
            end: '2020-01-15T23:00:00.000Z',
        });
        expect(range).toEqual({
            start: '2020-01-14T23:00:00.000Z',
            end: '2020-01-15T23:00:00.000Z',
        });
    });

    it('falls back to the server day when bounds are missing or invalid', () => {
        const now = new Date(2020, 0, 15, 12);
        const expected = {
            start: new Date(2020, 0, 15).toISOString(),
            end: new Date(2020, 0, 16).toISOString(),
        };
        expect(resolveDayRange({}, now)).toEqual(expected);
        expect(resolveDayRange({ start: 'nope', end: 'nope' }, now)).toEqual(expected);
        expect(
            resolveDayRange(
                { start: '2020-01-15T23:00:00.000Z', end: '2020-01-14T23:00:00.000Z' },
                now,
            ),
        ).toEqual(expected);
    });
});

describe('localDayRange', () => {
    it('spans local midnight to the next local midnight', () => {
        const range = localDayRange(new Date(2020, 0, 15, 18, 30));
        expect(range).toEqual({
            start: new Date(2020, 0, 15).toISOString(),
            end: new Date(2020, 0, 16).toISOString(),
        });
    });
});
