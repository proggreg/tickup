import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
    daysBetween,
    daysRange,
    groupTasksByDay,
    localDayKey,
    monthGridDays,
    moveByDays,
    parseDayKey,
    shiftDate,
    shiftMonth,
    visibleDays,
    weekDays,
} from '../../app/utils/calendar';

const originalTz = process.env.TZ;

beforeAll(() => {
    process.env.TZ = 'Europe/London';
    // Guard: the BST cases below prove nothing if the timezone didn't change.
    expect(new Date('2026-07-01T00:00:00Z').getHours()).toBe(1);
});

afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
});

describe('localDayKey', () => {
    it('uses the local day for a due date stored as local midnight in BST', () => {
        expect(localDayKey('2026-07-14T23:00:00.000Z')).toBe('2026-07-15');
    });

    it('accepts Date objects, as set on newly added tasks', () => {
        expect(localDayKey(new Date(2026, 0, 5, 18, 30))).toBe('2026-01-05');
    });

    it('is null for missing and invalid dates', () => {
        expect(localDayKey(undefined)).toBeNull();
        expect(localDayKey(null)).toBeNull();
        expect(localDayKey('not a date')).toBeNull();
    });
});

describe('monthGridDays', () => {
    const keys = (year: number, month: number) =>
        monthGridDays(new Date(year, month, 15)).map(localDayKey);

    it('covers the month in full weeks, starting on Monday', () => {
        // December 2026 starts on a Tuesday and ends on a Thursday.
        const days = keys(2026, 11);
        expect(days).toHaveLength(35);
        expect(days[0]).toBe('2026-11-30');
        expect(days[1]).toBe('2026-12-01');
        expect(days.at(-1)).toBe('2027-01-03');
    });

    it('adds no extra weeks when the month already fits', () => {
        // February 2027 starts on a Monday and has exactly four weeks.
        const days = keys(2027, 1);
        expect(days).toHaveLength(28);
        expect(days[0]).toBe('2027-02-01');
        expect(days.at(-1)).toBe('2027-02-28');
    });

    it('uses six weeks when needed, and puts a Sunday 1st at the end of its week', () => {
        const days = keys(2026, 2); // 1 March 2026 is a Sunday
        expect(days).toHaveLength(42);
        expect(days[6]).toBe('2026-03-01');
    });

    it('includes 29 February in a leap year', () => {
        expect(keys(2028, 1)).toContain('2028-02-29');
        expect(keys(2027, 1)).not.toContain('2027-02-29');
    });

    it('has every day once across clock changes', () => {
        for (const month of [2, 9]) {
            const days = keys(2026, month);
            expect(new Set(days).size).toBe(days.length);
        }
    });
});

describe('parseDayKey', () => {
    it('is local midnight on that day', () => {
        expect(parseDayKey('2026-07-15')).toEqual(new Date(2026, 6, 15));
    });

    it('is null for anything that is not a real day', () => {
        for (const key of ['2026-02-31', '2026-7-1', 'today', '', undefined, ['2026-07-15']]) {
            expect(parseDayKey(key)).toBeNull();
        }
    });
});

describe('daysRange', () => {
    it('runs from the first local midnight to the one after the last day', () => {
        // The clocks go forward on 29 March 2026, so the end is in BST.
        const days = [new Date(2026, 2, 28, 15), new Date(2026, 2, 29, 9)];
        expect(daysRange(days)).toEqual({
            start: '2026-03-28T00:00:00.000Z',
            end: '2026-03-29T23:00:00.000Z',
        });
    });
});

describe('shiftMonth', () => {
    it('moves across a year end', () => {
        expect(localDayKey(shiftMonth(new Date(2026, 11, 26), 1))).toBe('2027-01-26');
        expect(localDayKey(shiftMonth(new Date(2027, 0, 26), -1))).toBe('2026-12-26');
    });

    it('stops at the last day of a shorter month', () => {
        expect(localDayKey(shiftMonth(new Date(2027, 0, 31), 1))).toBe('2027-02-28');
    });
});

describe('weekDays', () => {
    it('runs Monday to Sunday across a year end', () => {
        const days = weekDays(new Date(2027, 0, 3)).map(localDayKey); // a Sunday
        expect(days).toHaveLength(7);
        expect(days[0]).toBe('2026-12-28');
        expect(days[6]).toBe('2027-01-03');
    });

    it('has every day once when the clocks change', () => {
        // The clocks go back on Sunday 25 October 2026.
        expect(weekDays(new Date(2026, 9, 25, 12)).map(localDayKey)).toEqual(
            [19, 20, 21, 22, 23, 24, 25].map((day) => `2026-10-${day}`),
        );
    });
});

describe('visibleDays', () => {
    it('is the month grid, the week or the day', () => {
        const date = new Date(2026, 11, 26);
        expect(visibleDays(date, 'month')).toEqual(monthGridDays(date));
        expect(visibleDays(date, 'week')).toEqual(weekDays(date));
        expect(visibleDays(date, 'day')).toEqual([date]);
    });
});

describe('shiftDate', () => {
    const shift = (day: string, range: CalendarRange, steps: number) =>
        localDayKey(shiftDate(parseDayKey(day)!, range, steps));

    it('moves by the range', () => {
        expect(shift('2026-12-26', 'day', 1)).toBe('2026-12-27');
        expect(shift('2026-12-26', 'week', 1)).toBe('2027-01-02');
        expect(shift('2026-12-26', 'month', -1)).toBe('2026-11-26');
    });

    it('is not a day out after the clocks go back', () => {
        expect(shift('2026-10-25', 'day', 1)).toBe('2026-10-26');
        expect(shift('2026-10-24', 'week', 1)).toBe('2026-10-31');
    });
});

describe('daysBetween', () => {
    it('counts calendar days, whatever the times and across a clock change', () => {
        expect(daysBetween(new Date(2026, 2, 28, 23), new Date(2026, 2, 30, 1))).toBe(2);
        expect(daysBetween(new Date(2026, 6, 15), new Date(2026, 6, 14, 18))).toBe(-1);
        expect(daysBetween(new Date(2026, 6, 15), new Date(2026, 6, 15, 18))).toBe(0);
    });
});

describe('moveByDays', () => {
    it('keeps the local time of day, across a clock change', () => {
        // The clocks go forward on 29 March 2026.
        expect(moveByDays('2026-03-28T09:00:00.000Z', 2)).toEqual(new Date(2026, 2, 30, 9));
    });

    it('crosses into another month', () => {
        expect(localDayKey(moveByDays(new Date(2026, 0, 31), 10))).toBe('2026-02-10');
        expect(localDayKey(moveByDays(new Date(2026, 1, 1), -1))).toBe('2026-01-31');
    });
});

describe('groupTasksByDay', () => {
    const july = (day: number, hours = 0) => new Date(2026, 6, day, hours).toISOString();
    const week = weekDays(new Date(2026, 6, 15)); // 13 to 19 July
    const names = (days: Map<string, Task[]>) =>
        Object.fromEntries([...days].map(([key, tasks]) => [key, tasks.map((t) => t.name)]));

    it('groups by local day and leaves out tasks without a due date', () => {
        const late = { name: 'late', dueDate: '2026-07-15T20:00:00.000Z' } as Task;
        const midnight = { name: 'midnight', dueDate: '2026-07-14T23:00:00.000Z' } as Task;
        const undated = { name: 'undated', startDate: july(14) } as Task;

        const days = groupTasksByDay([late, midnight, undated], week);

        expect([...days.keys()]).toEqual(['2026-07-15']);
        expect(days.get('2026-07-15')).toEqual([late, midnight]);
    });

    it('puts a task on every day from its start date to its due date', () => {
        const task = { name: 'span', startDate: july(14, 18), dueDate: july(16) } as Task;
        expect([...groupTasksByDay([task], week).keys()]).toEqual([
            '2026-07-14',
            '2026-07-15',
            '2026-07-16',
        ]);
    });

    it('fills only the days asked for when a task runs past them', () => {
        const task = { name: 'long', startDate: july(1), dueDate: july(31) } as Task;
        expect(groupTasksByDay([task], week).size).toBe(7);
    });

    it('uses only the due date when the start date is after it', () => {
        const task = { name: 'odd', startDate: july(18), dueDate: july(14) } as Task;
        expect([...groupTasksByDay([task], week).keys()]).toEqual(['2026-07-14']);
    });

    it('lists tasks due that day first, then ones in progress, then closed ones', () => {
        const tasks = [
            { name: 'closed', status: 'Closed', dueDate: july(14) },
            { name: 'running', startDate: july(14), dueDate: july(15) },
            { name: 'due', dueDate: july(14) },
        ] as Task[];

        const days = groupTasksByDay(tasks, week, (task) => task.status === 'Closed');

        expect(names(days)).toEqual({
            '2026-07-14': ['due', 'running', 'closed'],
            '2026-07-15': ['running'],
        });
    });
});
