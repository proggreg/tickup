import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alignTaskDates } from '../../app/utils/taskDates';

const originalTz = process.env.TZ;

beforeAll(() => {
    process.env.TZ = 'Europe/London';
    // Guard: the BST case below proves nothing if the timezone didn't change.
    expect(new Date('2026-07-01T00:00:00Z').getHours()).toBe(1);
});

afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
});

const early = '2026-01-05T00:00:00.000Z';
const late = '2026-01-09T00:00:00.000Z';

describe('alignTaskDates', () => {
    it('moves the due date when the start is set after it', () => {
        expect(alignTaskDates({ startDate: late, dueDate: early }, 'startDate')).toEqual({
            startDate: late,
            dueDate: late,
        });
    });

    it('moves the start date when the due date is set before it', () => {
        expect(alignTaskDates({ startDate: late, dueDate: early }, 'dueDate')).toEqual({
            startDate: early,
            dueDate: early,
        });
    });

    it('leaves dates that are already in order alone', () => {
        const dates = { startDate: early, dueDate: late };
        expect(alignTaskDates(dates, 'startDate')).toEqual(dates);
        expect(alignTaskDates(dates, 'dueDate')).toEqual(dates);
    });

    it('ignores the time when both are on the same local day', () => {
        // 15 July in BST, though the due date is still 14 July in UTC.
        const dates = {
            startDate: '2026-07-15T17:00:00.000Z',
            dueDate: '2026-07-14T23:00:00.000Z',
        };
        expect(alignTaskDates(dates, 'startDate')).toEqual(dates);
    });

    it('leaves the other date alone when one is cleared or missing', () => {
        expect(alignTaskDates({ startDate: null, dueDate: early }, 'startDate')).toEqual({
            startDate: null,
            dueDate: early,
        });
        expect(alignTaskDates({ startDate: late, dueDate: null }, 'dueDate')).toEqual({
            startDate: late,
            dueDate: null,
        });
        expect(alignTaskDates({ startDate: late }, 'startDate').dueDate).toBeUndefined();
    });
});
