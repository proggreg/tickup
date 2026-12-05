<script setup lang="ts">
const listsStore = useListsStore();
const settingsStore = useSettingsStore();
const { mobile } = useDisplay();
const props = withDefaults(defineProps<{ task: Task; depth?: number }>(), { depth: 0 });

const hasSubtasks = computed(() => !!props.task.subtasks?.length);
const expanded = ref(true);
const doneSubtasks = computed(
    () => props.task.subtasks?.filter((s: Task) => s.status === 'Closed').length ?? 0,
);

function selectTodo(task: Task) {
    listsStore.setCurrentTodo(task);
    if (mobile.value) {
        navigateTo(`/todo/${task.id}`);
    } else {
        listsStore.panelOpen = true;
    }
}

function toggleTodo(task: Task) {
    task.status = task.status === 'Closed' ? 'Open' : 'Closed';
    listsStore.updateTodo(task);
}

function statusColor(status: string): string {
    return settingsStore.statuses.find((s: Status) => s.name === status)?.color ?? '#005ac2';
}

const today = new Date();
today.setHours(0, 0, 0, 0);

function relativeDue(dueDate: string, done: boolean): { text: string; overdue: boolean } | null {
    if (!dueDate) return null;
    const d = new Date(dueDate);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    const overdue = diff < 0 && !done;
    let text: string;
    if (diff < 0) text = diff === -1 ? 'Yesterday' : `${-diff}d ago`;
    else if (diff === 0) text = 'Today';
    else if (diff === 1) text = 'Tomorrow';
    else text = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return { text, overdue };
}
</script>

<template>
    <div>
        <div
            class="task-row d-flex align-center ga-3 py-3 pr-4 rounded-lg"
            :class="{
                'task-row--selected':
                    listsStore.currentTodo?.id === task.id && listsStore.panelOpen,
            }"
            :style="{ paddingLeft: `${8 + depth * 28}px` }"
            data-testid="task-row"
            :data-depth="depth"
            @click="selectTodo(task)"
        >
            <v-btn
                v-if="hasSubtasks"
                icon
                size="x-small"
                variant="text"
                density="compact"
                class="flex-shrink-0"
                data-testid="subtasks-toggle"
                :aria-label="expanded ? 'Hide subtasks' : 'Show subtasks'"
                :aria-expanded="expanded"
                @click.stop="expanded = !expanded"
            >
                <v-icon size="16">
                    {{ expanded ? 'mdi-chevron-down' : 'mdi-chevron-right' }}
                </v-icon>
            </v-btn>
            <span v-else class="flex-shrink-0" style="width: 20px" />
            <button
                class="task-check d-flex align-center justify-center flex-shrink-0"
                :style="{ border: `2px solid ${statusColor(task.status)}` }"
                @click.stop="toggleTodo(task)"
            />
            <span
                class="flex-grow-1 text-truncate text-body-2 font-weight-medium task-name"
                :data-testid="depth === 0 ? 'todo-title' : 'subtask-title'"
            >
                {{ task.name }}
            </span>
            <span
                v-if="hasSubtasks"
                class="text-caption font-weight-medium text-medium-emphasis flex-shrink-0"
                data-testid="subtask-count"
            >
                {{ doneSubtasks }}/{{ task.subtasks!.length }}
            </span>
            <div>
                <PriorityIcon :level="task.priorityLev" style="margin-top: -2px" />
            </div>
            <span
                class="w-20 d-inline-flex align-center ga-1 text-caption font-weight-medium flex-shrink-0"
                :class="relativeDue(task.dueDate, false)?.overdue ? 'text-error' : 'text-disabled'"
            >
                <div style="width: 70px">
                    <v-icon size="13">
                        {{
                            relativeDue(task.dueDate, false)?.overdue
                                ? 'mdi-calendar-alert'
                                : 'mdi-calendar-blank-outline'
                        }}
                    </v-icon>
                    {{ relativeDue(task.dueDate, false)?.text }}
                </div>
            </span>
            <v-icon class="task-chevron flex-shrink-0" size="18" color="medium-emphasis">
                mdi-chevron-right
            </v-icon>
        </div>
        <div v-if="hasSubtasks && expanded" data-testid="subtask-group">
            <ListRow
                v-for="subtask in task.subtasks"
                :key="subtask.id"
                :task="subtask"
                :depth="depth + 1"
            />
        </div>
    </div>
</template>

<style scoped>
.task-row {
    cursor: pointer;
    transition: background 0.1s;
}

.task-row:hover {
    background: rgba(80, 96, 118, 0.06);
}

.task-row:hover .task-chevron {
    opacity: 1;
}

.task-row--selected {
    background: rgb(var(--v-theme-primary-container));
}

.task-row--closed {
    opacity: 0.65;
}

.task-check {
    width: 18px;
    height: 18px;
    border-radius: 4px;
    background: transparent;
    cursor: pointer;
    padding: 0;
    transition:
        background 0.12s,
        border-color 0.12s;
}

.task-check--done {
    border: none !important;
}

.task-name {
    font-size: 0.9375rem;
}

.task-name--done {
    text-decoration: line-through;
    color: rgba(42, 52, 57, 0.6);
}

.task-chevron {
    opacity: 0;
    transition: opacity 0.1s;
}
</style>
