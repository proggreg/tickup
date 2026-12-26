<script setup lang="ts">
const listsStore = useListsStore();
const currentView = ref<View>('list');
const newTodoName = ref('');

// Until this list has loaded, currentList is empty or still the previous list.
const listReady = ref(false);

onBeforeMount(async () => {
    await listsStore.getCurrentList();
    listReady.value = true;
    const defaultView = listsStore.currentList?.defaultView;
    if (defaultView && views.some(v => v.key === defaultView)) {
        currentView.value = defaultView;
    }
});

if (!listsStore.currentList) {
    navigateTo('/');
}

if (listsStore.currentList) {
    useHead({ title: `TickUp:${listsStore.currentList.name}` });
}

const openCount = computed(
    () => listsStore.currentList?.todos?.filter((t: Task) => t.status !== 'Closed').length ?? 0,
);

async function addTodo() {
    const name = newTodoName.value.trim();
    if (!name) return;
    listsStore.newTodo.name = name;
    await listsStore.addTodo();
    newTodoName.value = '';
}

// Inline rename, same rules as renaming from the side nav.
const renaming = ref(false);
const draftName = ref('');

function startRename() {
    draftName.value = listsStore.currentList?.name ?? '';
    renaming.value = true;
}

function cancelRename() {
    renaming.value = false;
}

async function commitRename() {
    if (!renaming.value) return;
    renaming.value = false;
    const list = listsStore.currentList;
    const name = draftName.value.trim();
    if (!list || !name || name === list.name) return;
    list.name = name;
    const navEntry = listsStore.lists.find((l: List) => l.id === list.id);
    if (navEntry) navEntry.name = name;
    useHead({ title: `TickUp:${name}` });
    await listsStore.updateList(list);
}

const views: { key: View; icon: string; label: string }[] = [
    { key: 'list', icon: 'mdi-format-list-bulleted', label: 'List' },
    { key: 'table', icon: 'mdi-table', label: 'Table' },
    { key: 'board', icon: 'mdi-view-column-outline', label: 'Board' },
    { key: 'calendar', icon: 'mdi-calendar-month-outline', label: 'Calendar' },
];
</script>

<template>
    <div class="overflow-y-auto fill-height flex-grow-1">
        <div
            class="mx-auto px-0 pt-0 pb-8 px-md-6 pt-md-6 pb-md-12"
            style="width: 100%"
        >
            <div>
                <!-- Header: wraps so the view switcher drops below the title on phones -->
                <div class="list-header d-flex flex-wrap align-center mb-3">
                    <div class="list-header__title d-flex align-center ga-3">
                        <v-avatar
                            rounded="lg"
                            size="40"
                            color="primary-container"
                            class="flex-shrink-0"
                            data-testid="list-icon-tile"
                        >
                            <v-icon
                                color="on-primary-container"
                                size="22"
                            >
                                {{ listsStore.currentList?.icon || 'mdi-format-list-bulleted' }}
                            </v-icon>
                        </v-avatar>
                        <div
                            class="flex-grow-1"
                            style="min-width: 0"
                        >
                            <v-text-field
                                v-if="renaming"
                                v-model="draftName"
                                autofocus
                                hide-details
                                density="compact"
                                variant="outlined"
                                class="list-title-input"
                                aria-label="List name"
                                data-testid="list-title-input"
                                @keydown.enter="($event.target as HTMLInputElement).blur()"
                                @keydown.esc="cancelRename"
                                @blur="commitRename"
                            />
                            <h1
                                v-else
                                class="list-title ma-0"
                            >
                                <button
                                    type="button"
                                    class="list-title-btn d-flex align-center ga-2"
                                    title="Rename list"
                                    data-testid="list-title"
                                    :disabled="!listReady"
                                    @click="startRename"
                                >
                                    <span class="list-title-text">{{ listsStore.currentList?.name }}</span>
                                    <v-icon
                                        size="16"
                                        class="list-title-pencil flex-shrink-0"
                                    >
                                        mdi-pencil-outline
                                    </v-icon>
                                </button>
                            </h1>
                            <span class="text-secondary text-body-2 font-weight-medium text-no-wrap">
                                {{ openCount }} open
                            </span>
                        </div>
                    </div>
                    <!-- Pinned to the right edge with the switcher last, so the sort chip
                         (List view only, label width varies) never shifts the switcher. -->
                    <div
                        class="list-header__controls d-flex flex-nowrap align-center justify-end ga-2 ms-auto"
                        data-testid="list-header-controls"
                    >
                        <ListSort v-if="currentView === 'list'" />
                        <div
                            class="view-switcher pa-1 rounded-lg d-flex flex-shrink-0"
                            data-testid="view-switcher"
                        >
                            <button
                                v-for="v in views"
                                :key="v.key"
                                class="view-btn d-flex align-center justify-center ga-1 px-3"
                                :class="{ 'view-btn--active': currentView === v.key }"
                                :aria-label="v.label"
                                :title="v.label"
                                @click="currentView = v.key"
                            >
                                <v-icon size="15">
                                    {{ v.icon }}
                                </v-icon>
                                <!-- Four labels don't fit on a phone -->
                                <span class="d-none d-sm-inline">{{ v.label }}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Add task bar -->
                <div
                    class="add-task-bar d-flex align-center px-4 mb-5 ga-3"
                    data-testid="new-todo-input"
                >
                    <v-icon
                        color="primary"
                        size="18"
                    >
                        mdi-plus
                    </v-icon>
                    <input
                        v-model="newTodoName"
                        placeholder="Add a task…"
                        class="add-task-input flex-grow-1"
                        @keydown.enter="addTodo"
                    >
                </div>
            </div>

            <!-- List and calendar views with optional side panel -->
            <template v-if="currentView === 'list' || currentView === 'calendar'">
                <div class="d-flex ga-4">
                    <div class="flex-grow-1 overflow-hidden">
                        <ListSimple v-if="currentView === 'list'" />
                        <Calendar
                            v-else
                            :tasks="listsStore.currentList.todos ?? []"
                        />
                    </div>
                    <Transition name="panel">
                        <TodoPanel
                            v-if="listsStore.panelOpen"
                            @close="listsStore.panelOpen = false"
                        />
                    </Transition>
                </div>
            </template>

            <div v-else-if="currentView === 'table'">
                <ListTable />
            </div>
            <Board v-else-if="currentView === 'board'" />
        </div>
    </div>
</template>

<style scoped>
.list-header {
    gap: 12px 16px;
}

.list-header__title {
    flex: 1 1 220px;
    min-width: 0;
}

/* Below md the controls always take their own line, so whether the sort chip
   is shown can't decide if they wrap (which made the switcher jump rows). */
@media (max-width: 959.98px) {
    .list-header__title {
        flex-basis: 100%;
    }
}

.list-title-btn {
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: text;
    text-align: left;
    color: inherit;
    font: inherit;
}

.list-title-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.list-title-pencil {
    opacity: 0.45;
}

.list-title-btn:hover .list-title-pencil,
.list-title-btn:focus-visible .list-title-pencil {
    opacity: 1;
}

.list-title-input :deep(input) {
    font-family: Manrope, sans-serif;
    font-weight: 800;
    font-size: 20px;
}

.list-title {
    font-family: Manrope, sans-serif;
    font-weight: 800;
    font-size: 24px;
    letter-spacing: -0.01em;
    color: rgb(var(--v-theme-on-surface));
}

.view-switcher {
    background: rgb(var(--v-theme-surface-light));
}

.view-btn {
    height: 30px;
    border: none;
    cursor: pointer;
    font-family: Inter, sans-serif;
    font-size: 0.8125rem;
    font-weight: 600;
    border-radius: 7px;
    background: transparent;
    color: rgba(var(--v-theme-on-surface), 0.6);
    transition:
        background 0.1s,
        color 0.1s,
        box-shadow 0.1s;
}

.view-btn--active {
    background: white;
    color: rgb(var(--v-theme-primary));
    box-shadow: 0 1px 2px rgba(var(--v-theme-on-surface), 0.1);
}

.add-task-bar {
    height: 44px;
    background: white;
    border: 1.5px solid rgba(var(--v-border-color), 0.18);
    border-radius: 11px;
    box-shadow: 0 1px 2px rgba(var(--v-theme-on-surface), 0.04);
}

.add-task-input {
    border: none;
    outline: none;
    background: transparent;
    font-family: Inter, sans-serif;
    font-size: 0.9375rem;
    color: rgb(var(--v-theme-on-surface));
    min-width: 0;
}

.add-task-input::placeholder {
    color: rgba(var(--v-theme-on-surface), 0.4);
}

.panel-enter-active,
.panel-leave-active {
    transition:
        transform 0.22s ease,
        opacity 0.22s;
}

.panel-enter-from,
.panel-leave-to {
    transform: translateX(20px);
    opacity: 0;
}
</style>
