<script setup lang="ts">
const listsStore = useListsStore();
const { selectTodo } = useTodoActions();

const { status, collapsed = false } = defineProps<{ status: Status; collapsed?: boolean }>();
defineEmits<{ toggleCollapse: [] }>();

const pillStyle = computed(() => ({
    background: status.color,
    color: readableTextOn(status.color ?? ''),
}));
const laneStyle = computed(() => ({ '--lane-accent': status.color }));

function startComposing() {
    isComposing.value = true;
}

const isComposing = ref(false);
const newTodoName = ref('');

const today = new Date();
today.setHours(0, 0, 0, 0);

const todos = computed(() => {
    if (!listsStore.currentList?.todos?.length || !status?.name) return [];
    return listsStore.currentList.todos.filter((todo: Task) => todo.status === status.name);
});

function isOverdue(todo: Task): boolean {
    if (!todo.dueDate || todo.status === 'Closed') return false;
    const d = new Date(todo.dueDate);
    d.setHours(0, 0, 0, 0);
    return d < today;
}

function formatDue(todo: Task): string {
    if (!todo.dueDate) return '';
    const d = new Date(todo.dueDate);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diff === -1) return 'Yesterday';
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function toggleStatus(todo: Task) {
    todo.status = todo.status === 'Closed' ? 'Open' : 'Closed';
    listsStore.updateTodo(todo);
}

function handleDragChange(evt: any) {
    if (evt?.added?.element) {
        const todo = evt.added.element as Task;
        if (todo.status !== status.name) {
            todo.status = status.name;
            listsStore.updateTodo(todo);
        }
    }
}

async function submitCard() {
    const name = newTodoName.value.trim();
    if (!name) return;
    listsStore.newTodo.name = name;
    listsStore.newTodo.status = status.name;
    newTodoName.value = '';
    isComposing.value = false;
    await listsStore.addTodo();
}

function onComposerKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitCard();
    }
    if (e.key === 'Escape') {
        isComposing.value = false;
        newTodoName.value = '';
    }
}
</script>

<template>
    <!-- Collapsed: a narrow strip with the status name running down it -->
    <section
        v-if="collapsed"
        class="lane lane--collapsed"
        :style="laneStyle"
        :aria-label="`${status.name} (collapsed)`"
        data-testid="board-column"
        :data-status="status.name"
    >
        <v-btn
            icon="mdi-chevron-double-right"
            variant="text"
            size="36"
            :aria-label="`Expand ${status.name}`"
            data-testid="board-column-toggle"
            @click="$emit('toggleCollapse')"
        />
        <span class="status-pill status-pill--vertical" :style="pillStyle">
            <v-icon size="15">{{ statusIcon(status.name) }}</v-icon>
            {{ status.name }}
        </span>
        <span class="lane__count" data-testid="board-column-count">{{ todos.length }}</span>
    </section>

    <section
        v-else
        class="lane"
        :style="laneStyle"
        :aria-label="status.name"
        data-testid="board-column"
        :data-status="status.name"
    >
        <!-- Column header -->
        <div class="lane__header">
            <span class="status-pill" :style="pillStyle">
                <v-icon size="15">{{ statusIcon(status.name) }}</v-icon>
                {{ status.name }}
            </span>
            <span class="lane__count" data-testid="board-column-count">{{ todos.length }}</span>
            <v-spacer />
            <v-btn
                icon="mdi-chevron-double-left"
                variant="text"
                size="34"
                :aria-label="`Collapse ${status.name}`"
                data-testid="board-column-toggle"
                @click="$emit('toggleCollapse')"
            />
            <v-btn
                icon="mdi-plus"
                variant="text"
                size="34"
                :aria-label="`Add a task to ${status.name}`"
                @click="startComposing"
            />
            <BoardOptions :status="status" />
        </div>

        <!-- Column body -->
        <div class="lane__body">
            <!-- Composer -->
            <div v-if="isComposing" class="card card--composer">
                <v-textarea
                    v-model="newTodoName"
                    placeholder="What needs doing?"
                    :rows="2"
                    auto-grow
                    hide-details
                    variant="plain"
                    density="compact"
                    autofocus
                    aria-label="New task name"
                    @keydown="onComposerKey"
                />
                <div class="d-flex ga-2 mt-2">
                    <v-btn
                        size="small"
                        color="primary"
                        variant="flat"
                        @mousedown.prevent="submitCard"
                    >
                        Add task
                    </v-btn>
                    <v-btn
                        size="small"
                        variant="text"
                        @mousedown.prevent="
                            isComposing = false;
                            newTodoName = '';
                        "
                    >
                        Cancel
                    </v-btn>
                </div>
            </div>

            <!-- Draggable cards -->
            <draggable
                :list="todos"
                item-key="id"
                group="status"
                class="d-flex flex-column ga-2"
                style="min-height: 4px"
                @change="handleDragChange"
            >
                <template #item="{ element: todo }">
                    <div
                        class="card todo-card"
                        :class="{ 'card--closed': todo.status === 'Closed' }"
                        role="link"
                        tabindex="0"
                        @click="selectTodo(todo)"
                        @keydown.enter="selectTodo(todo)"
                    >
                        <button
                            type="button"
                            class="card__status"
                            :aria-label="
                                todo.status === 'Closed'
                                    ? `Reopen ${todo.name}`
                                    : `Close ${todo.name}`
                            "
                            @click.stop="toggleStatus(todo)"
                        >
                            <v-icon size="20">
                                {{ statusIcon(todo.status) }}
                            </v-icon>
                        </button>

                        <div class="card__body">
                            <div class="card__title">
                                {{ todo.name }}
                            </div>

                            <!-- Meta row -->
                            <div
                                v-if="
                                    findPriority(todo.priorityLev).key !== 'none' ||
                                    findTaskType(todo.type) ||
                                    todo.dueDate ||
                                    todo.subtasks?.length
                                "
                                class="d-flex flex-wrap align-center ga-2"
                            >
                                <TaskTypeIcon :type="todo.type" size="13" />
                                <PriorityIcon
                                    v-if="findPriority(todo.priorityLev).key !== 'none'"
                                    :level="todo.priorityLev"
                                    size="13"
                                />
                                <span
                                    v-if="todo.dueDate"
                                    class="d-inline-flex align-center ga-1 text-caption font-weight-medium"
                                    :class="isOverdue(todo) ? 'text-error' : 'text-secondary'"
                                >
                                    <v-icon size="13">
                                        {{
                                            isOverdue(todo)
                                                ? 'mdi-calendar-alert'
                                                : 'mdi-calendar-blank-outline'
                                        }}
                                    </v-icon>
                                    {{ formatDue(todo) }}
                                </span>
                                <span
                                    v-if="todo.subtasks?.length"
                                    class="d-inline-flex align-center ga-1 text-caption font-weight-medium text-secondary"
                                >
                                    <v-icon size="13">mdi-checkbox-multiple-blank-outline</v-icon>
                                    {{
                                        todo.subtasks.filter((s) => s.status === 'Closed').length
                                    }}/{{ todo.subtasks.length }}
                                </span>
                            </div>
                        </div>
                    </div>
                </template>
            </draggable>

            <!-- Empty state -->
            <button
                v-if="todos.length === 0 && !isComposing"
                type="button"
                class="create-task"
                data-testid="board-create-task"
                @click="startComposing"
            >
                <v-icon size="18"> mdi-plus </v-icon>
                Create task
            </button>
        </div>
    </section>
</template>

<style scoped>
.lane {
    flex: 0 0 min(85vw, 320px);
    scroll-snap-align: start;
    display: flex;
    flex-direction: column;
    padding: 6px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--lane-accent) 6%, rgb(var(--v-theme-surface-light)));
    border: 1px solid rgba(var(--v-border-color), 0.12);
}

.lane--collapsed {
    flex: 0 0 52px;
    align-items: center;
    gap: 12px;
    padding: 8px 0 14px;
    cursor: default;
}

.lane__header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 2px 6px;
}

.lane__count {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 15px;
    color: rgb(var(--v-theme-secondary));
}

.lane__body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0;
}

.status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    max-width: 180px;
    padding: 0 12px 0 9px;
    border-radius: 9px;
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 13px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.status-pill--vertical {
    writing-mode: vertical-rl;
    height: auto;
    max-width: none;
    max-height: 260px;
    width: 30px;
    padding: 10px 0;
}

.card {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px 10px 10px;
    border-radius: 12px;
    background: rgb(var(--v-theme-surface));
    border: 1px solid rgba(var(--v-border-color), 0.16);
    box-shadow: 0 1px 2px rgba(var(--v-theme-on-surface), 0.04);
    cursor: pointer;
    transition:
        box-shadow 0.12s,
        transform 0.12s;
}

.card:hover {
    transform: translateY(-1px);
    box-shadow: 0 6px 20px rgba(var(--v-theme-on-surface), 0.08);
}

.card:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}

.card--composer {
    display: block;
    cursor: default;
    border-color: var(--lane-accent);
}

.card--closed .card__title {
    color: rgb(var(--v-theme-secondary));
    text-decoration: line-through;
}

.card__status {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    margin-top: -1px;
    padding: 0;
    border: 0;
    background: transparent;
    border-radius: 50%;
    color: var(--lane-accent);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
}

.card__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.card__title {
    font-weight: 600;
    font-size: 15px;
    line-height: 1.35;
    color: rgb(var(--v-theme-on-surface));
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
}

.create-task {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 14px;
    border-radius: 12px;
    border: 1.5px solid color-mix(in srgb, var(--lane-accent) 45%, transparent);
    background: color-mix(in srgb, var(--lane-accent) 8%, rgb(var(--v-theme-surface)));
    color: rgb(var(--v-theme-on-surface));
    font-weight: 600;
    font-size: 15px;
    cursor: pointer;
}
</style>
