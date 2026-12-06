let inFlight: Promise<void> | null = null;

/**
 * Task types offered in pickers: the built-in ones plus custom types the user
 * has used on any task. Custom types are loaded once per session.
 */
export function useTaskTypes() {
    const usedTypes = useState<string[]>('task-types-used', () => []);
    const loaded = useState('task-types-loaded', () => false);

    const options = computed(() => taskTypeOptions(usedTypes.value));

    function loadUsedTypes(): Promise<void> {
        if (loaded.value) return Promise.resolve();
        // Share one request between callers, e.g. opening the menu and creating a type.
        inFlight ??= $fetch<string[]>('/api/todo/types')
            .then((types) => {
                usedTypes.value = [...new Set([...usedTypes.value, ...types])];
                loaded.value = true;
            })
            .catch((e) => {
                // Built-in types still work; custom ones show up once a later load succeeds.
                console.error('Failed to load task types:', e);
            })
            .finally(() => {
                inFlight = null;
            });
        return inFlight;
    }

    /** Remembers a newly created custom type so it is offered straight away. */
    function rememberType(value: string) {
        if (value && !usedTypes.value.includes(value)) {
            usedTypes.value = [...usedTypes.value, value];
        }
    }

    return { options, loadUsedTypes, rememberType };
}
