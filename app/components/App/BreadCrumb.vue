<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const listsStore = useListsStore();
const parentTodo = ref<Todo | null>(null);
const isLoading = ref(true);
const transitionKey = ref(0);

async function loadTodo(id: string | string[]) {
    try {
        isLoading.value = true;

        const todo = await $fetch<Todo>(`/api/todo/${id}`);
        listsStore.setCurrentTodo(todo);

        // Explicitly fetch subtasks for this todo
        await listsStore.fetchSubtasks(id as string);

        // If this is a subtask, ensure we have the correct parent todo
        if (todo.parentId) {
            const needsNewParent = !parentTodo.value || parentTodo.value.id !== todo.parentId;
            if (needsNewParent) {
                parentTodo.value = await $fetch<Todo>(`/api/todo/${todo.parentId}`);
            }
        }
        else {
            // No parent for this todo
            parentTodo.value = null;
        }

        if (todo && todo.listId) {
            const list = await $fetch<List>(`/api/list/${todo.listId}`);
            listsStore.setCurrentList(list);
        }

        // Only bump the transition key once everything for this todo is loaded,
        // so the fade happens between fully-rendered states.
        transitionKey.value++;
    }
    finally {
        isLoading.value = false;
    }
}

watch(
    () => route.params.id,
    (id) => {
        if (id) loadTodo(id);
    },
    { immediate: true },
);

const backTestId = computed(() => {
    if (parentTodo.value) return 'nav-back-parent';
    if (listsStore.currentTodo?.listId && listsStore.currentList?.id) return 'nav-back-list';
    return 'nav-back-home';
});
</script>

<template>
    <div class="breadcrumb">
        <!-- Top bar: back on the left, page actions (share, more) on the right -->
        <div class="breadcrumb-bar">
            <NuxtLink
                v-if="!isLoading"
                :data-testid="backTestId"
                class="breadcrumb-back"
                aria-label="Back"
                @click="router.back"
            >
                <i class="mdi mdi-chevron-left breadcrumb-back__icon" />
            </NuxtLink>
            <div class="flex-grow-1" />
            <slot name="actions" />
        </div>

        <!-- Where the task lives: list, then the parent task for subtasks -->
        <nav
            v-if="!isLoading"
            class="breadcrumb-trail"
            aria-label="Breadcrumb"
            data-testid="todo-breadcrumb"
        >
            <NuxtLink
                v-if="listsStore.currentList?.id"
                :to="`/list/${listsStore.currentList.id}`"
                class="breadcrumb-segment"
            >
                <span class="breadcrumb-list-icon">
                    <i
                        class="mdi"
                        :class="listsStore.currentList.icon || 'mdi-format-list-bulleted'"
                    />
                </span>
                {{ listsStore.currentList.name }}
            </NuxtLink>
            <template v-if="parentTodo">
                <span class="breadcrumb-sep">/</span>
                <NuxtLink
                    :to="`/todo/${parentTodo.id}`"
                    class="breadcrumb-segment"
                >
                    <i class="mdi mdi-checkbox-marked-circle-outline breadcrumb-segment__icon" />
                    {{ parentTodo.name }}
                </NuxtLink>
            </template>
        </nav>
    </div>
</template>

<style scoped>
.breadcrumb {
    max-width: 820px;
    margin: 0 auto 12px;
}

.breadcrumb-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
}

.breadcrumb-back {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    color: rgb(var(--v-theme-on-surface));
    text-decoration: none;
    cursor: pointer;
    transition: background 0.15s;
    flex-shrink: 0;
}

.breadcrumb-back:hover {
    background: rgba(var(--v-border-color), 0.1);
}

.breadcrumb-back__icon {
    font-size: 28px;
}

.breadcrumb-trail {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 4px 4px 0;
}

.breadcrumb-segment {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: 0.9375rem;
    font-weight: 600;
    color: rgb(var(--v-theme-secondary));
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.15s;
}

.breadcrumb-segment:hover {
    color: rgb(var(--v-theme-primary));
}

.breadcrumb-list-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    flex-shrink: 0;
    font-size: 14px;
    background: rgb(var(--v-theme-primary-container));
    color: rgb(var(--v-theme-on-primary-container));
}

.breadcrumb-segment__icon {
    font-size: 16px;
}

.breadcrumb-sep {
    color: rgba(var(--v-theme-on-surface), 0.3);
    flex-shrink: 0;
}
</style>
