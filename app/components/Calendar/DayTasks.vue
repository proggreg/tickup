<script setup lang="ts">
const { date, tasks } = defineProps<{ date: Date; tasks: Task[] }>();
const { isTodoClosed } = useTodoStatus();

const label = computed(() =>
    date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
);
</script>

<template>
    <section
        :aria-label="label"
        data-testid="calendar-day-tasks"
    >
        <h3 class="text-subtitle-1 font-weight-bold mb-2">
            {{ label }}
        </h3>
        <v-card
            variant="flat"
            border
            class="pa-2"
        >
            <p
                v-if="!tasks.length"
                class="text-center text-body-2 text-medium-emphasis pa-6"
            >
                No tasks due
            </p>
            <ListRow
                v-for="task in tasks"
                :key="task.id"
                :task="task"
                :class="{
                    'opacity-60 text-decoration-line-through': isTodoClosed(task.status),
                }"
            />
        </v-card>
    </section>
</template>
