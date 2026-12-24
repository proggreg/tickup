<script setup lang="ts">
const { showLabel = false } = defineProps<{ showLabel?: boolean }>();
const listsStore = useListsStore();

function select(value: string) {
    listsStore.currentTodo.priorityLev = value;
    listsStore.updateTodo(listsStore.currentTodo);
}
</script>

<template>
    <PriorityMenu
        :model-value="listsStore.currentTodo.priorityLev"
        testid="todo-priority-button"
        :show-label="showLabel"
        :item-testid="(level) => `todo-priority-${level}`"
        @update:model-value="select"
    />
</template>
