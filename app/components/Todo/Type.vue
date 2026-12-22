<script setup lang="ts">
const listsStore = useListsStore();

function select(value: string | null) {
    listsStore.currentTodo.type = value;
    listsStore.updateTodo(listsStore.currentTodo);
}
</script>

<template>
    <TaskTypeMenu
        :model-value="listsStore.currentTodo.type"
        testid="todo-type-button"
        @update:model-value="select"
    />
</template>
