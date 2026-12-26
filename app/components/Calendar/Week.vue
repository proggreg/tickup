<script setup lang="ts">
const { date, tasksByDay } = defineProps<{ date: Date; tasksByDay: Map<string, Task[]> }>();
const emit = defineEmits<{ moveTask: [task: Task, day: Date] }>();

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
            @drop-task="emit('moveTask', $event, day)"
        />
    </div>
</template>
