export interface TaskTypeOption {
    /** Value stored in the todo's `type` column. */
    value: string;
    label: string;
    color: string;
    icon: string;
}

/** Built-in types. Any other non-empty `type` value is a custom type the user created. */
export const DEFAULT_TASK_TYPES: readonly TaskTypeOption[] = [
    { value: 'bug', label: 'Bug', color: 'error', icon: 'mdi-bug' },
    { value: 'feature', label: 'Feature', color: 'primary', icon: 'mdi-star-four-points' },
    { value: 'task', label: 'Task', color: 'info', icon: 'mdi-checkbox-marked-circle-outline' },
    { value: 'chore', label: 'Chore', color: 'grey', icon: 'mdi-broom' },
];

const CUSTOM_TYPE_ICON = 'mdi-tag-outline';
const CUSTOM_TYPE_COLOR = 'secondary';

/** Longest custom type name accepted. */
export const MAX_TASK_TYPE_LENGTH = 40;

/** Trims, collapses whitespace and caps the length; returns '' for blank input. */
export function normaliseTaskType(value: string | null | undefined): string {
    return (value?.trim().replace(/\s+/g, ' ') ?? '').slice(0, MAX_TASK_TYPE_LENGTH).trim();
}

/** The option for a stored type, or null when the todo has no type. */
export function findTaskType(value: string | null | undefined): TaskTypeOption | null {
    const normalised = normaliseTaskType(value);
    if (!normalised) return null;

    const builtIn = DEFAULT_TASK_TYPES.find((t) => t.value === normalised.toLowerCase());
    if (builtIn) return builtIn;

    return {
        value: normalised,
        label: normalised,
        color: CUSTOM_TYPE_COLOR,
        icon: CUSTOM_TYPE_ICON,
    };
}

/**
 * The value to store for a type: a built-in type's lowercase value, a custom
 * type's normalised name, or null to clear it.
 */
export function canonicalTaskType(value: string | null | undefined): string | null {
    return findTaskType(value)?.value ?? null;
}

/**
 * Built-in types first, then the custom types in `used`, each once.
 * Custom types are matched case-insensitively so "Spike" and "spike" appear once.
 */
export function taskTypeOptions(used: readonly (string | null | undefined)[]): TaskTypeOption[] {
    const options = [...DEFAULT_TASK_TYPES];
    const seen = new Set(options.map((t) => t.value));

    for (const value of used) {
        const option = findTaskType(value);
        if (!option) continue;
        const key = option.value.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        options.push(option);
    }

    return options;
}
