<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        type?: string | null;
        size?: string | number;
    }>(),
    {
        type: null,
        size: 14,
    },
);

const taskType = computed(() => findTaskType(props.type));
</script>

<template>
    <v-icon
        v-if="taskType"
        data-testid="todo-type-icon"
        :data-type="taskType.value"
        :title="taskType.label"
        :color="taskType.color"
        :size="size"
        :icon="taskType.icon"
    />
</template>
