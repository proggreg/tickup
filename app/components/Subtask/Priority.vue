<script setup lang="ts">
const { subtask, index } = defineProps<{ subtask: Task; index: number }>();
const emit = defineEmits(['updatePriority']);
</script>

<template>
    <PriorityMenu
        :model-value="subtask.priorityLev"
        :testid="`subtask-priority-${index}`"
        :item-testid="(level) => `subtask-priority-${level}-${index}`"
        @update:model-value="(value) => emit('updatePriority', value)"
    />
</template>
