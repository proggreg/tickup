<script setup lang="ts">
const {
    date,
    tasks,
    movable = false,
} = defineProps<{
    date: Date;
    tasks: Task[];
    /** Lets tasks be dragged to and from other days on desktop. */
    movable?: boolean;
}>();
const emit = defineEmits<{ dragStart: []; dropTask: [task: Task] }>();

const { isTodoClosed } = useTodoStatus();
const { smAndDown } = useDisplay();

const isToday = computed(() => localDayKey(date) === localDayKey(new Date()));
const label = computed(() =>
    date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
);

function onDrop(event: { added?: { element: Task } }) {
    if (event.added) emit('dropTask', event.added.element);
}
</script>

<template>
    <section :aria-label="label" data-testid="calendar-day-tasks">
        <h3
            class="text-subtitle-1 font-weight-bold mb-2"
            :class="{ 'text-primary': isToday }"
            :aria-current="isToday ? 'date' : undefined"
        >
            {{ label }}
        </h3>
        <v-card variant="flat" border>
            <draggable
                :model-value="tasks"
                item-key="id"
                v-bind="CALENDAR_DRAG_OPTIONS"
                :disabled="!movable || smAndDown"
                class="pa-2"
                @start="emit('dragStart')"
                @change="onDrop"
            >
                <template #item="{ element: task }">
                    <ListRow
                        :task="task"
                        :class="{
                            'opacity-60 text-decoration-line-through': isTodoClosed(task.status),
                        }"
                    />
                </template>
                <template #footer>
                    <p
                        v-if="!tasks.length"
                        class="text-center text-body-2 text-medium-emphasis pa-3"
                    >
                        No tasks due
                    </p>
                </template>
            </draggable>
        </v-card>
    </section>
</template>
