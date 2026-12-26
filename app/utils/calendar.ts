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

/** The same day `months` away, or that month's last day when it is shorter. */
export function shiftMonth(date: Date, months: number): Date {
    const year = date.getFullYear();
    const month = date.getMonth() + months;
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(date.getDate(), lastDay));
}

/** `value` moved to another local day, keeping its local time of day. */
export function moveToDay(value: Date | string, day: Date): Date {
    const moved = new Date(value);
    moved.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    return moved;
}

/** Tasks keyed by the local day they are due. Tasks without a due date are left out. */
export function groupTasksByDay(tasks: readonly Task[]): Map<string, Task[]> {
    const days = new Map<string, Task[]>();
    for (const task of tasks) {
        const key = localDayKey(task.dueDate);
        if (!key) continue;
        const day = days.get(key);
        if (day) day.push(task);
        else days.set(key, [task]);
    }
    return days;
}
