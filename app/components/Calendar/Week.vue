<script setup lang="ts">
const { date, tasksByDay } = defineProps<{ date: Date; tasksByDay: Map<string, Task[]> }>();
const emit = defineEmits<{ moveTask: [task: Task, from: Date, to: Date] }>();

// A task can be on several days, so note which one it is dragged from.
const dragFrom = ref(date);

const days = computed(() => {
    return weekDays(date).map((day) => {
        const key = localDayKey(day)!;
        return { key, day, tasks: tasksByDay.get(key) ?? [] };
    });
});
</script>

<template>
    <div class="d-flex flex-column ga-4">
        <CalendarDayTasks
            v-for="{ key, day, tasks } in days"
            :key="key"
            :date="day"
            :tasks="tasks"
            movable
            :data-date="key"
            @drag-start="dragFrom = day"
            @drop-task="emit('moveTask', $event, dragFrom, day)"
        />
    </div>
</template>
