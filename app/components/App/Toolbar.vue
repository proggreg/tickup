<script setup lang="ts">
import { flattenTree, removeFromTree } from '~/stores/helpers';

const on = useToolbar();
const store = useListsStore();

// Subtasks are nested under their parents, so look through the whole tree
const selectedTodos = computed(() =>
    flattenTree(store.currentList.todos ?? []).filter((todo) => todo.selected),
);

const toolbarOn = computed(() => selectedTodos.value.length > 0);

function deleteSelected() {
    // TODO use delete many
    for (const todo of [...selectedTodos.value]) {
        if (!todo.id) continue;
        store.deleteTodo(todo.id);
        store.currentList.todos = removeFromTree(store.currentList.todos ?? [], todo.id);
    }

    on.value = false;
}
</script>

<template>
    <v-snackbar v-model="toolbarOn" timeout="-1">
        <template #text>
            <v-btn @click="on = false"> Dismiss </v-btn>
        </template>
        <template #actions>
            <v-btn @click="deleteSelected"> Delete </v-btn>
        </template>
    </v-snackbar>
</template>
