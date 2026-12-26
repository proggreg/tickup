<script setup lang="ts">
const MAX_TASKS = 3;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const { tasksByDay } = defineProps<{ tasksByDay: Map<string, Task[]> }>();
const emit = defineEmits<{
    openTask: [task: Task];
    moveTask: [task: Task, day: Date];
}>();
const date = defineModel<Date>('date', { required: true });

const { isTodoClosed } = useTodoStatus();
const { smAndDown } = useDisplay();
const todayKey = localDayKey(new Date())!;
const selectedKey = computed(() => localDayKey(date.value));

// The busy day showing all its tasks instead of the first few.
const expandedKey = ref<string | null>(null);

const days = computed(() =>
    monthGridDays(date.value).map((day) => {
        const key = localDayKey(day)!;
        const tasks = tasksByDay.get(key) ?? [];
        const busy = tasks.length > MAX_TASKS;
        const expanded = busy && key === expandedKey.value;
        const count = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
        const name = day.toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
        });
        return {
            key,
            day,
            tasks,
            busy,
            expanded,
            visible: expanded ? tasks : tasks.slice(0, MAX_TASKS),
            hidden: tasks.length - MAX_TASKS,
            name,
            label: `${name}, ${count}`,
            outside: day.getMonth() !== date.value.getMonth(),
        };
    }),
);

const isOverdue = (task: Task, key: string) => key < todayKey && !isTodoClosed(task.status);

// `added` only fires on the day a task is dropped on, and not when it was already there.
function onDrop(event: { added?: { element: Task } }, day: Date) {
    if (event.added) emit('moveTask', event.added.element, day);
}
</script>

<template>
    <v-card variant="flat" border>
        <div class="calendar-grid">
            <div
                v-for="weekday in WEEKDAYS"
                :key="weekday"
                class="text-caption font-weight-bold text-medium-emphasis text-center py-2"
            >
                {{ weekday }}
            </div>
            <!-- The day number is the accessible control; clicking anywhere else in the cell is a shortcut for it. -->
            <div
                v-for="cell in days"
                :key="cell.key"
                class="calendar-day d-flex flex-column border-t pa-1 cursor-pointer"
                :class="{ 'bg-primary-container': cell.key === selectedKey }"
                data-testid="calendar-day"
                :data-date="cell.key"
                @click="date = cell.day"
            >
                <div class="d-flex justify-center justify-md-start">
                    <v-btn
                        icon
                        size="28"
                        :variant="cell.key === todayKey ? 'flat' : 'text'"
                        :color="cell.key === todayKey ? 'primary' : undefined"
                        :class="{ 'text-medium-emphasis': cell.outside && cell.key !== todayKey }"
                        :aria-label="cell.label"
                        :aria-pressed="cell.key === selectedKey"
                        :aria-current="cell.key === todayKey ? 'date' : undefined"
                    >
                        {{ cell.day.getDate() }}
                    </v-btn>
                </div>

                <!-- Phones: just the number of tasks -->
                <div class="d-flex d-md-none justify-center mt-1">
                    <v-chip
                        v-if="cell.tasks.length"
                        size="x-small"
                        color="primary"
                        aria-hidden="true"
                        data-testid="calendar-day-count"
                    >
                        {{ cell.tasks.length }}
                    </v-chip>
                </div>

                <draggable
                    :model-value="cell.visible"
                    item-key="id"
                    v-bind="CALENDAR_DRAG_OPTIONS"
                    :disabled="smAndDown"
                    class="d-none d-md-flex flex-column flex-grow-1 ga-1 mt-1"
                    @change="onDrop($event, cell.day)"
                >
                    <template #item="{ element: task }">
                        <button
                            type="button"
                            class="text-caption text-start text-truncate rounded px-2 bg-surface-light"
                            :class="{
                                'opacity-60 text-decoration-line-through': isTodoClosed(
                                    task.status,
                                ),
                                'text-error': isOverdue(task, cell.key),
                            }"
                            :title="task.name"
                            data-testid="calendar-task"
                            @click.stop="$emit('openTask', task)"
                        >
                            <v-icon
                                v-if="isOverdue(task, cell.key)"
                                icon="mdi-calendar-alert"
                                size="12"
                                role="img"
                                aria-label="Overdue"
                                :aria-hidden="false"
                            />
                            {{ task.name }}
                        </button>
                    </template>
                    <template #footer>
                        <button
                            v-if="cell.busy"
                            type="button"
                            class="text-caption text-start font-weight-bold text-medium-emphasis px-2"
                            :aria-expanded="cell.expanded"
                            :aria-label="
                                cell.expanded
                                    ? `Show less on ${cell.name}`
                                    : `+${cell.hidden} more on ${cell.name}`
                            "
                            data-testid="calendar-more"
                            @click="expandedKey = cell.expanded ? null : cell.key"
                        >
                            {{ cell.expanded ? 'Show less' : `+${cell.hidden} more` }}
                        </button>
                    </template>
                </draggable>
            </div>
        </div>
    </v-card>
</template>

<style scoped>
/* Seven equal columns: Vuetify's 12-column grid can't divide by seven. */
.calendar-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
}

.calendar-day {
    min-height: 64px;
}

@media (min-width: 960px) {
    .calendar-day {
        min-height: 124px;
    }
}
</style>
