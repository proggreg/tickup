export interface PriorityOption {
    key: 'high' | 'medium' | 'low' | 'none';
    label: string;
    value: string;
    color: string;
    icon: string;
}

export const NONE_PRIORITY: PriorityOption = {
    key: 'none',
    label: 'None',
    value: '',
    color: 'grey',
    icon: 'mdi-flag-outline',
};

export const PRIORITIES: readonly PriorityOption[] = [
    { key: 'high', label: 'High', value: 'high', color: 'error', icon: 'mdi-flag' },
    { key: 'medium', label: 'Medium', value: 'medium', color: 'warning', icon: 'mdi-flag' },
    { key: 'low', label: 'Low', value: 'low', color: 'success', icon: 'mdi-flag' },
    NONE_PRIORITY,
];

// Lowercased so legacy stored values like 'High' still resolve.
export function findPriority(value: string | null | undefined): PriorityOption {
    const normalised = value?.toLowerCase() ?? '';
    return PRIORITIES.find((p) => p.value === normalised) ?? NONE_PRIORITY;
}
