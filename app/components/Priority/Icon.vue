<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        level?: string | null;
        size?: string | number;
    }>(),
    {
        level: '',
        size: 14,
    },
);

const priority = computed(() => findPriority(props.level));
</script>

<template>
    <v-icon
        v-if="priority.key !== 'none'"
        data-testid="todo-priority-icon"
        :data-priority="priority.key"
        :title="`${priority.label} priority`"
        :color="priority.color"
        :size="size"
        :icon="priority.icon"
    />
</template>
