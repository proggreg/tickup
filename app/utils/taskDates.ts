import { localDayKey } from './calendar';

export interface TaskDates {
    startDate?: string | null;
    dueDate?: string | null;
}

/**
 * Stops a task starting after it is due. When the date that was just changed
 * crosses the other one, the other moves to the same day. Compares local days,
 * so times within a day don't matter, and leaves missing dates alone.
 */
export function alignTaskDates(dates: TaskDates, changed: 'startDate' | 'dueDate'): TaskDates {
    const { startDate, dueDate } = dates;
    const startDay = localDayKey(startDate);
    const dueDay = localDayKey(dueDate);
    if (!startDay || !dueDay || startDay <= dueDay) return { startDate, dueDate };

    return changed === 'startDate'
        ? { startDate, dueDate: startDate }
        : { startDate: dueDate, dueDate };
}
