<script setup lang="ts">
const settingsStore = useSettingsStore();
const listsStore = useListsStore();
const { isTodoClosed } = useTodoStatus();

// One group per status, in the user's status order, plus any status a todo
// has that isn't in the settings (so no todo is ever hidden).
const groups = computed(() => {
    const todos = listsStore.currentList?.todos ?? [];
    const names = settingsStore.statuses.map(s => s.name);
    for (const todo of todos) {
        if (todo.status && !names.includes(todo.status)) names.push(todo.status);
    }
    return names.map(name => ({
        status: settingsStore.statuses.find(s => s.name === name) ?? { name, color: '#717c82' },
        todos: todos.filter((t: Task) => t.status === name),
    }));
});

// Sorting applies inside every group.
type SortKey = 'name' | 'dueDate';
const sort = ref<{ key: SortKey; order: 'asc' | 'desc' } | null>(null);

function toggleSort(key: SortKey) {
    if (sort.value?.key !== key) sort.value = { key, order: 'asc' };
    else if (sort.value.order === 'asc') sort.value = { key, order: 'desc' };
    else sort.value = null;
}

function sorted(todos: Task[]) {
    if (!sort.value) return todos;
    const { key, order } = sort.value;
    const dir = order === 'asc' ? 1 : -1;
    return [...todos].sort((a, b) => {
        if (key === 'name') return dir * (a.name ?? '').localeCompare(b.name ?? '');
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        return dir * (da - db);
    });
}

// Collapsed groups are remembered per list; closed/done start collapsed.
const storageKey = computed(() => `table-collapsed-${listsStore.currentList?.id ?? 'none'}`);
const collapsed = ref<string[]>([]);

function load() {
    try {
        const stored = localStorage.getItem(storageKey.value);
        collapsed.value = stored
            ? JSON.parse(stored)
            : settingsStore.statuses.filter(s => isTodoClosed(s.name)).map(s => s.name);
    }
    catch {
        collapsed.value = [];
    }
}

onMounted(load);
watch(storageKey, load);

function toggleGroup(name: string) {
    collapsed.value = collapsed.value.includes(name)
        ? collapsed.value.filter(n => n !== name)
        : [...collapsed.value, name];
    localStorage.setItem(storageKey.value, JSON.stringify(collapsed.value));
}
</script>

<template>
    <div
        class="status-table"
        data-testid="status-table"
    >
        <ListTableGroup
            v-for="group in groups"
            :key="group.status.name"
            :status="group.status"
            :todos="sorted(group.todos)"
            :collapsed="collapsed.includes(group.status.name)"
            :sort="sort"
            @toggle="toggleGroup(group.status.name)"
            @sort="toggleSort"
        />
        <AppEmptyState v-if="!listsStore.currentList?.todos?.length" />
    </div>
</template>

<style scoped>
.status-table {
    display: flex;
    flex-direction: column;
    gap: 20px;
}
</style>
