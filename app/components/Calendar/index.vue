<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';

const { tasks } = defineProps<{ tasks: Task[] }>();

/** The selected day. The month shown is always the one it is in. */
const date = defineModel<Date>('date', { default: () => new Date() });

/** How much is shown at once. */
const range = defineModel<CalendarRange>('range', { default: 'month' });

const listsStore = useListsStore();
const { openTodo } = useTodoActions();
const { notify } = useNotification();
const { isTodoClosed } = useTodoStatus();

// Open tasks first, so closed ones are what "+N more" hides on a busy day.
const tasksByDay = computed(() =>
    groupTasksByDay([
        ...tasks.filter(task => !isTodoClosed(task.status)),
        ...tasks.filter(task => isTodoClosed(task.status)),
    ]),
);
const selectedTasks = computed(() => tasksByDay.value.get(localDayKey(date.value)!) ?? []);

const title = computed(() => {
    if (range.value === 'week') {
        const days = weekDays(date.value);
        return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).formatRange(
            days[0]!,
            days[6]!,
        );
    }
    return date.value.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
});

// The day's tasks are often below the fold, so "+N more" has to bring them into view.
const dayTasks = useTemplateRef<ComponentPublicInstance>('dayTasks');
async function showDay(day: Date) {
    date.value = day;
    await nextTick();
    dayTasks.value?.$el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function moveTask(task: Task, day: Date) {
    try {
        await listsStore.rescheduleTodo(task, day);
    }
    catch {
        notify(`"${task.name}" couldn't be moved. Please try again.`);
    }
}
</script>

<template>
    <div data-testid="calendar">
        <div class="d-flex flex-wrap align-center ga-1 mb-3">
            <h2
                class="text-h6 font-weight-bold flex-grow-1"
                aria-live="polite"
                data-testid="calendar-title"
            >
                {{ title }}
            </h2>
            <v-btn-toggle
                v-model="range"
                mandatory
                variant="tonal"
                density="compact"
                rounded="lg"
                divided
                aria-label="Calendar range"
                class="me-1"
                data-testid="calendar-range"
            >
                <v-btn
                    v-for="option in CALENDAR_RANGES"
                    :key="option"
                    :value="option"
                    :text="option"
                    size="small"
                    class="text-capitalize"
                />
            </v-btn-toggle>
            <v-btn
                variant="tonal"
                size="small"
                class="text-none"
                @click="date = new Date()"
            >
                Today
            </v-btn>
            <v-btn
                icon="mdi-chevron-left"
                variant="text"
                size="small"
                :aria-label="`Previous ${range}`"
                @click="date = shiftDate(date, range, -1)"
            />
            <v-btn
                icon="mdi-chevron-right"
                variant="text"
                size="small"
                :aria-label="`Next ${range}`"
                @click="date = shiftDate(date, range, 1)"
            />
        </div>

        <CalendarWeek
            v-if="range === 'week'"
            :date="date"
            :tasks-by-day="tasksByDay"
            @move-task="moveTask"
        />
        <template v-else>
            <CalendarMonth
                v-if="range === 'month'"
                v-model:date="date"
                :tasks-by-day="tasksByDay"
                class="mb-5"
                @open-task="openTodo"
                @move-task="moveTask"
                @show-day="showDay"
            />
            <CalendarDayTasks
                ref="dayTasks"
                :date="date"
                :tasks="selectedTasks"
            />
        </template>
    </div>
</template>
