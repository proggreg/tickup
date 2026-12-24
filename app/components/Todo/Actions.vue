<script setup lang="ts">
// Share and "more" actions for the full task page. The side panel has its own
// header buttons, so this is only used on /todo/:id.
const listsStore = useListsStore();
const router = useRouter();
const { notify } = useNotification();
const confirmDelete = ref(false);

async function share() {
    const url = window.location.href;
    const title = listsStore.currentTodo?.name ?? 'Task';
    if (navigator.share) {
        try {
            await navigator.share({ title, url });
        }
        catch {
            // The user closed the share sheet.
        }
        return;
    }
    await navigator.clipboard?.writeText(url);
    notify('Link copied');
}

async function deleteTodo() {
    if (!listsStore.currentTodo?.id) return;
    const listId = listsStore.currentTodo.listId;
    await listsStore.deleteTodo(listsStore.currentTodo.id);
    confirmDelete.value = false;
    router.push(listId ? `/list/${listId}` : '/');
}
</script>

<template>
    <div class="d-flex align-center ga-1">
        <v-btn
            icon="mdi-export-variant"
            variant="text"
            size="small"
            aria-label="Share task"
            data-testid="todo-share"
            @click="share"
        />
        <v-menu location="bottom end">
            <template #activator="{ props }">
                <v-btn
                    v-bind="props"
                    icon="mdi-dots-horizontal"
                    variant="text"
                    size="small"
                    aria-label="More actions"
                    data-testid="todo-more"
                />
            </template>
            <v-list
                density="compact"
                min-width="180"
            >
                <v-list-item
                    title="Delete task"
                    prepend-icon="mdi-trash-can-outline"
                    base-color="error"
                    data-testid="todo-delete"
                    @click="confirmDelete = true"
                />
            </v-list>
        </v-menu>

        <v-dialog
            v-model="confirmDelete"
            max-width="300"
        >
            <v-card
                rounded="lg"
                title="Delete task"
            >
                <v-card-text>
                    Are you sure you want to delete "{{ listsStore.currentTodo?.name }}"?
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn @click="confirmDelete = false">
                        Cancel
                    </v-btn>
                    <v-btn
                        color="error"
                        variant="flat"
                        data-testid="todo-delete-confirm"
                        @click="deleteTodo"
                    >
                        Delete
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>
    </div>
</template>
