type DayRangeQuery = {
    start?: unknown;
    end?: unknown;
};

function parseDate(value: unknown): Date | null {
    if (typeof value !== 'string' || !value) {
        return null;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/** Parses required [start, end) bounds, or returns null if either is missing or invalid. */
export function parseRange(query: DayRangeQuery) {
    const start = parseDate(query.start);
    const end = parseDate(query.end);
    if (!start || !end || start >= end) return null;
    return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Resolves the [start, end) bounds of "today" for todo date filters.
 *
 * The server runs in UTC, but due dates are picked in the user's local
 * timezone (e.g. local midnight is stored as 23:00Z the day before in BST).
 * Clients therefore pass their own local day bounds as `start`/`end`; the
 * server's own day is only used as a fallback (e.g. for MCP callers).
 */
export function resolveDayRange(query: DayRangeQuery, now = new Date()) {
    const range = parseRange(query);
    if (range) return range;

    const fallbackStart = new Date(now);
    fallbackStart.setHours(0, 0, 0, 0);
    const fallbackEnd = new Date(fallbackStart);
    fallbackEnd.setDate(fallbackEnd.getDate() + 1);

    return { start: fallbackStart.toISOString(), end: fallbackEnd.toISOString() };
}
