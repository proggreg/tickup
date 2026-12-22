<script setup lang="ts">
type SortKey = 'name' | 'dueDate';

const props = defineProps<{
    status: Status;
    todos: Task[];
    collapsed: boolean;
    sort: { key: SortKey; order: 'asc' | 'desc' } | null;
}>();
const emit = defineEmits<{ toggle: []; sort: [key: SortKey] }>();

const listsStore = useListsStore();
const settingsStore = useSettingsStore();
const { mdAndUp } = useDisplay();
const { isTodoClosed } = useTodoStatus();

const groupId = useId();
const pillStyle = computed(() => ({
    background: props.status.color,
    color: readableTextOn(props.status.color ?? ''),
}));

const today = new Date();
today.setHours(0, 0, 0, 0);

function isOverdue(todo: Task) {
    if (!todo.dueDate || isTodoClosed(todo.status)) return false;
    const d = new Date(todo.dueDate);
    d.setHours(0, 0, 0, 0);
    return d < today;
}

function formatDue(todo: Task) {
    if (!todo.dueDate) return '';
    const d = new Date(todo.dueDate);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diff === -1) return 'Yesterday';
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function ariaSort(key: SortKey) {
    if (props.sort?.key !== key) return 'none';
    return props.sort.order === 'asc' ? 'ascending' : 'descending';
}

function sortIcon(key: SortKey) {
    if (props.sort?.key !== key) return '';
    return props.sort.order === 'asc' ? 'mdi-arrow-up' : 'mdi-arrow-down';
}

function setStatus(todo: Task, status: string) {
    todo.status = status;
    listsStore.updateTodo(todo);
}

function open(todo: Task) {
    listsStore.setCurrentTodo(todo);
    navigateTo(`/todo/${todo.id}`);
}

// Inline "Add Task"
const composing = ref(false);
const newName = ref('');

async function createTodo() {
    const name = newName.value.trim();
    composing.value = false;
    newName.value = '';
    if (!name) return;
    await listsStore.addTodo({ ...createNewTodoState(), name, status: props.status.name });
}
</script>

<template>
    <section
        class="group"
        :aria-labelledby="`${groupId}-title`"
        data-testid="table-group"
        :data-status="status.name"
    >
        <!-- Group header -->
        <div class="group__header">
            <v-btn
                :icon="collapsed ? 'mdi-menu-right' : 'mdi-menu-down'"
                variant="text"
                size="32"
                :aria-expanded="!collapsed"
                :aria-controls="`${groupId}-table`"
                :aria-label="`${collapsed ? 'Expand' : 'Collapse'} ${status.name}`"
                data-testid="table-group-toggle"
                @click="emit('toggle')"
            />
            <button
                :id="`${groupId}-title`"
                type="button"
                class="status-pill"
                :style="pillStyle"
                @click="emit('toggle')"
            >
                <v-icon size="15">
                    {{ statusIcon(status.name) }}
                </v-icon>
                {{ status.name }}
            </button>
            <span
                class="group__count"
                data-testid="table-group-count"
            >{{ todos.length }}</span>
        </div>

        <table
            v-show="!collapsed"
            :id="`${groupId}-table`"
            class="group__table"
        >
            <thead>
                <tr>
                    <th class="col-status">
                        <span class="sr-only">Status</span>
                    </th>
                    <th :aria-sort="ariaSort('name')">
                        <button
                            type="button"
                            class="th-sort"
                            @click="emit('sort', 'name')"
                        >
                            Name
                            <v-icon
                                v-if="sortIcon('name')"
                                size="14"
                            >
                                {{ sortIcon('name') }}
                            </v-icon>
                        </button>
                    </th>
                    <th
                        v-if="mdAndUp"
                        class="col-due"
                        :aria-sort="ariaSort('dueDate')"
                    >
                        <button
                            type="button"
                            class="th-sort"
                            @click="emit('sort', 'dueDate')"
                        >
                            Due
                            <v-icon
                                v-if="sortIcon('dueDate')"
                                size="14"
                            >
                                {{ sortIcon('dueDate') }}
                            </v-icon>
                        </button>
                    </th>
                    <th
                        v-if="mdAndUp"
                        class="col-actions"
                    >
                        <span class="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="todo in todos"
                    :key="todo.id"
                    class="row"
                    tabindex="0"
                    @click="open(todo)"
                    @keydown.enter.self="open(todo)"
                >
                    <td class="col-status">
                        <v-menu>
                            <template #activator="{ props: menuProps }">
                                <button
                                    v-bind="menuProps"
                                    type="button"
                                    class="status-ring"
                                    :style="{ color: status.color }"
                                    :aria-label="`Status: ${todo.status}. Change status of ${todo.name}`"
                                    data-testid="status-button"
                                    @click.stop
                                >
                                    <v-icon size="20">
                                        {{ statusIcon(todo.status) }}
                                    </v-icon>
                                </button>
                            </template>
                            <v-list
                                min-width="200"
                                density="compact"
                            >
                                <v-list-item
                                    v-for="s in settingsStore.statuses"
                                    :key="s.name"
                                    :active="s.name === todo.status"
                                    @click="setStatus(todo, s.name)"
                                >
                                    <template #prepend>
                                        <v-icon
                                            size="18"
                                            :style="{ color: s.color }"
                                            class="mr-2"
                                        >
                                            {{ statusIcon(s.name) }}
                                        </v-icon>
                                    </template>
                                    <v-list-item-title>{{ s.name }}</v-list-item-title>
                                </v-list-item>
                            </v-list>
                        </v-menu>
                    </td>
                    <td>
                        <div class="d-flex align-center ga-2 min-w-0">
                            <span
                                class="row__name"
                                data-testid="todo-title"
                            >{{ todo.name }}</span>
                            <TaskTypeIcon :type="todo.type" />
                            <PriorityIcon :level="todo.priorityLev" />
                        </div>
                    </td>
                    <td
                        v-if="mdAndUp"
                        class="col-due"
                        :class="isOverdue(todo) ? 'text-error' : 'text-secondary'"
                    >
                        {{ formatDue(todo) }}
                    </td>
                    <td
                        v-if="mdAndUp"
                        class="col-actions"
                    >
                        <div class="d-flex align-center justify-end">
                            <v-checkbox
                                v-model="todo.selected"
                                density="compact"
                                hide-details
                                :aria-label="`Select ${todo.name}`"
                                @click.stop
                            />
                            <AppDeleteButton
                                :todo="todo"
                                @click.stop
                            />
                        </div>
                    </td>
                </tr>

                <!-- Add Task -->
                <tr class="row-add">
                    <td class="col-status" />
                    <td :colspan="mdAndUp ? 3 : 1">
                        <v-text-field
                            v-if="composing"
                            v-model="newName"
                            autofocus
                            variant="plain"
                            density="compact"
                            hide-details
                            placeholder="Task name"
                            :aria-label="`New task in ${status.name}`"
                            data-testid="table-new-todo-input"
                            @blur="createTodo"
                            @keyup.enter="($event.target as HTMLInputElement).blur()"
                            @keyup.esc="newName = ''; composing = false"
                        />
                        <button
                            v-else
                            type="button"
                            class="add-task"
                            :aria-label="`Add task to ${status.name}`"
                            data-testid="table-add-task"
                            @click="composing = true"
                        >
                            <v-icon size="18">
                                mdi-plus
                            </v-icon>
                            Add Task
                        </button>
                    </td>
                </tr>
            </tbody>
        </table>
    </section>
</template>

<style scoped>
.group__header {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
}

.group__count {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 15px;
    color: rgb(var(--v-theme-secondary));
}

.status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    max-width: 240px;
    padding: 0 12px 0 9px;
    border: 0;
    border-radius: 9px;
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 13px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
}

.group__table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
}

th {
    text-align: left;
    font-weight: 600;
    font-size: 13px;
    color: rgb(var(--v-theme-secondary));
    padding: 6px 8px;
    border-bottom: 1px solid rgba(var(--v-border-color), 0.16);
}

td {
    padding: 0 8px;
    height: 48px;
    border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
    vertical-align: middle;
}

.col-status {
    width: 40px;
    padding-left: 4px;
    padding-right: 0;
}

.col-due {
    width: 120px;
    font-size: 13px;
    font-weight: 500;
}

.col-actions {
    width: 110px;
}

.th-sort {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    padding: 0;
}

.row {
    cursor: pointer;
}

.row:hover,
.row:focus-visible {
    background: rgba(var(--v-theme-on-surface), 0.04);
    outline: none;
}

.row__name {
    font-size: 15px;
    font-weight: 500;
    color: rgb(var(--v-theme-on-surface));
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
}

.status-ring {
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.status-ring:hover {
    background: rgba(var(--v-theme-on-surface), 0.06);
}

.row-add td {
    border-bottom: 0;
}

.add-task {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    border: 0;
    background: transparent;
    color: rgb(var(--v-theme-secondary));
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    padding: 0;
}

.add-task:hover {
    color: rgb(var(--v-theme-primary));
}

.sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
}
</style>
