<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';

const { tasks } = defineProps<{ tasks: Task[] }>();

/** The selected day. The month shown is always the one it is in. */
const date = defineModel<Date>('date', { default: () => new Date() });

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

const monthLabel = computed(() =>
    date.value.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
);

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
        <div class="d-flex align-center ga-1 mb-3">
            <h2
                class="text-h6 font-weight-bold flex-grow-1"
                aria-live="polite"
                data-testid="calendar-title"
            >
                {{ monthLabel }}
            </h2>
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
                aria-label="Previous month"
                @click="date = shiftMonth(date, -1)"
            />
            <v-btn
                icon="mdi-chevron-right"
                variant="text"
                size="small"
                aria-label="Next month"
                @click="date = shiftMonth(date, 1)"
            />
        </div>

        <CalendarMonth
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
    </div>
</template>
