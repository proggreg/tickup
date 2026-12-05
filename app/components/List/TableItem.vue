<script setup lang="ts">
import AppDeleteButton from '../App/DeleteButton.vue';
import type { Column, GroupItem, TableItem } from '~~/types/table-item.types';
import ListStatus from './Status.vue';

const store = useListsStore();
const { xs } = useDisplay();
const props = defineProps<{
    groupItem: GroupItem;
    columns: Column[];
}>();

// Each top-level row followed by its subtasks (recursively), so they read as one group
const rows = computed(() => {
    const out: { key: string; todo: Task; depth: number }[] = [];
    const visit = (todo: Task, depth: number, key: string) => {
        out.push({ key, todo, depth });
        for (const sub of todo.subtasks ?? []) visit(sub, depth + 1, `${key}/${sub.id}`);
    };
    for (const item of props.groupItem.items as TableItem[]) visit(item.raw, 0, String(item.key));
    return out;
});

function showModal(todo: Task) {
    store.setCurrentTodo(todo);
    navigateTo(`/todo/${todo.id}`);
}

function formatDate(date: Date) {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-GB');
}
</script>

<template>
    <tr
        v-for="row in rows"
        :key="row.key"
        class="table-row"
        tabindex="0"
        :data-depth="row.depth"
        @click="showModal(row.todo)"
    >
        <td class="status-cell">
            <ListStatus :todo="row.todo" />
        </td>
        <template v-for="column in props.columns" :key="column.key">
            <template v-if="column.key !== 'data-table-group'">
                <td v-if="column.key === 'name'" colspan="6" class="text-h6">
                    <div
                        class="d-flex align-center ga-2"
                        :style="{ paddingLeft: `${row.depth * 28}px` }"
                    >
                        <v-icon v-if="row.depth" size="16" color="medium-emphasis">
                            mdi-subdirectory-arrow-right
                        </v-icon>
                        <v-text
                            class="text-h6 text-truncate"
                            :data-testid="row.depth ? 'subtask-title' : 'todo-title'"
                            style="max-width: 250px; display: block"
                            lines="1"
                        >
                            {{ row.todo.name }}
                        </v-text>
                        <PriorityIcon :level="row.todo.priorityLev" />
                    </div>
                </td>
                <td v-else-if="column.key === 'dueDate' && !xs" colspan="2" class="text-h6">
                    <v-text
                        class="text-h6 text-truncate"
                        style="max-width: 120px; display: block"
                        lines="1"
                    >
                        {{ formatDate(row.todo.dueDate) }}
                    </v-text>
                </td>
                <td v-else-if="column.key === 'actions' && !xs" colspan="4" class="text-h6">
                    <div class="d-flex justify-end">
                        <v-checkbox
                            v-model="row.todo.selected"
                            size="small"
                            density="compact"
                            hide-details
                            @click.stop
                        />
                        <AppDeleteButton :todo="row.todo" />
                    </div>
                </td>
            </template>
        </template>
    </tr>
</template>

<style scoped>
.table-row {
    cursor: pointer;
}
.status-cell {
    width: 10px;
}
</style>
