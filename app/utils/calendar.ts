export const CALENDAR_RANGES: readonly CalendarRange[] = ['month', 'week', 'day'];

/** Options for the `draggable`s that tasks are moved between. */
export const CALENDAR_DRAG_OPTIONS = {
    group: 'calendar',
    sort: false,
    // Firefox can't natively drag a <button>.
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 4,
    // Keeps scrolling by touch usable on large tablets.
    delay: 200,
    delayOnTouchOnly: true,
};

/**
 * The user's local calendar day as `YYYY-MM-DD`, or null for a missing or
 * invalid date. Never slice the ISO string instead: due dates are often stored
 * as local midnight, which in BST is 23:00Z on the day before.
 */
export function localDayKey(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/** Local midnight on a `YYYY-MM-DD` day, or null if it isn't a real date. */
export function parseDayKey(key: unknown): Date | null {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    const [year, month, day] = key.split('-').map(Number) as [number, number, number];
    const date = new Date(year, month - 1, day);
    // Date rolls 31 February over to March, so check it round-trips.
    return localDayKey(date) === key ? date : null;
}

/** ISO bounds of consecutive days: the first day's start up to the end of the last. */
export function daysRange(days: readonly Date[]): { start: string; end: string } {
    const first = days[0]!;
    const last = days.at(-1)!;
    return {
        start: new Date(first.getFullYear(), first.getMonth(), first.getDate()).toISOString(),
        end: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).toISOString(),
    };
}

/** Every day in the Monday-to-Sunday weeks that cover the month `date` is in. */
export function monthGridDays(date: Date): Date[] {
    const year = date.getFullYear();
    const month = date.getMonth();
    const leadingDays = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

    return Array.from({ length: cells }, (_, i) => new Date(year, month, 1 - leadingDays + i));
}

/** The Monday-to-Sunday week that `date` is in. */
export function weekDays(date: Date): Date[] {
    const monday = date.getDate() - ((date.getDay() + 6) % 7);
    return Array.from(
        { length: 7 },
        (_, i) => new Date(date.getFullYear(), date.getMonth(), monday + i),
    );
}

/** The days on screen when the calendar shows `range` around `date`. */
export function visibleDays(date: Date, range: CalendarRange): Date[] {
    if (range === 'day') return [date];
    return range === 'week' ? weekDays(date) : monthGridDays(date);
}

/** `date` moved by a number of months, weeks or days. */
export function shiftDate(date: Date, range: CalendarRange, steps: number): Date {
    if (range === 'month') return shiftMonth(date, steps);
    // Counts calendar days, not blocks of 24 hours, so clock changes don't shift it.
    const days = range === 'week' ? steps * 7 : steps;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** The same day `months` away, or that month's last day when it is shorter. */
export function shiftMonth(date: Date, months: number): Date {
    const year = date.getFullYear();
    const month = date.getMonth() + months;
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(date.getDate(), lastDay));
}

/** How many calendar days `to` is after `from`. */
export function daysBetween(from: Date | string, to: Date | string): number {
    // UTC days are always 24 hours long, so clock changes don't affect the count.
    const dayNumber = (value: Date | string) => {
        const date = new Date(value);
        return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
    };
    return dayNumber(to) - dayNumber(from);
}

/** `value` moved by a number of days, keeping its local time of day. */
export function moveByDays(value: Date | string, days: number): Date {
    const moved = new Date(value);
    moved.setDate(moved.getDate() + days);
    return moved;
}

/**
 * Tasks keyed by each of `days` they are on: from their start date to their due
 * date, or just the due date without a start. Tasks without a due date are left
 * out. Within a day, tasks due then come first, then ones in progress, then closed.
 */
export function groupTasksByDay(
    tasks: readonly Task[],
    days: readonly Date[],
    isClosed: (task: Task) => boolean = () => false,
): Map<string, Task[]> {
    const spans = tasks.flatMap((task) => {
        const due = localDayKey(task.dueDate);
        if (!due) return [];
        const start = localDayKey(task.startDate);
        // The API doesn't check the order, so ignore a start after the due date.
        return [{ task, due, start: start && start < due ? start : due, closed: isClosed(task) }];
    });

    const grouped = new Map<string, Task[]>();
    for (const day of days) {
        const key = localDayKey(day)!;
        const rank = (span: (typeof spans)[number]) => (span.closed ? 2 : span.due === key ? 0 : 1);
        const onDay = spans.filter((span) => span.start <= key && key <= span.due);
        if (!onDay.length) continue;
        grouped.set(
            key,
            onDay.sort((a, b) => rank(a) - rank(b)).map((span) => span.task),
        );
    }
    return grouped;
}
