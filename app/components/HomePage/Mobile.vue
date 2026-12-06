<script setup lang="ts">
const listsStore = useListsStore();
const dialog = useDialog();
const { user } = useCurrentUser();
const { isTodoClosed } = useTodoStatus();

onBeforeMount(() => {
    listsStore.getTodaysTodos();
    listsStore.getOverdueTodos();
    listsStore.getRecentTodos();
    listsStore.getLists();
});

const displayName = computed(() => {
    const meta = user.value?.user_metadata as Record<string, string> | undefined;
    return meta?.full_name || meta?.name || user.value?.email?.split('@')[0] || '';
});

const initials = computed(
    () =>
        displayName.value
            .split(/[\s._-]+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part[0]?.toUpperCase())
            .join('') || '?',
);

const dateStr = computed(() =>
    new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
);

const openTodayTodos = computed(() =>
    listsStore.todaysTodos.filter(todo => !isTodoClosed(todo.status)),
);
const doneTodos = computed(() =>
    listsStore.todaysTodos.filter(todo => isTodoClosed(todo.status)),
);

type TileKey = 'today' | 'overdue' | 'recent' | 'done';

const tiles = computed<{ key: TileKey; label: string; icon: string; color: string; count: number }[]>(
    () => [
        {
            key: 'today',
            label: 'Today',
            icon: 'mdi-calendar-today',
            color: 'primary',
            count: openTodayTodos.value.length,
        },
        {
            key: 'overdue',
            label: 'Overdue',
            icon: 'mdi-clock-alert-outline',
            color: 'error',
            count: listsStore.openOverdueTodos.length,
        },
        {
            key: 'recent',
            label: 'Recent',
            icon: 'mdi-history',
            color: 'secondary',
            count: listsStore.recentTodos.length,
        },
        {
            key: 'done',
            label: 'Done today',
            icon: 'mdi-check-circle-outline',
            color: 'success',
            count: doneTodos.value.length,
        },
    ],
);

// The tile whose todos are shown under the grid; remembered between visits.
const STORAGE_KEY = 'home-mobile-selected-tile';
const selected = ref<TileKey>('today');

onMounted(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as TileKey | null;
    if (stored && tiles.value.some(tile => tile.key === stored)) selected.value = stored;
});

watch(selected, key => localStorage.setItem(STORAGE_KEY, key));

const selectedTile = computed(() => tiles.value.find(tile => tile.key === selected.value)!);

function newList() {
    dialog.value = { open: true, page: 'list' };
}
</script>

<template>
    <div class="mobile-home pb-16">
        <!-- Title row -->
        <div class="d-flex align-center justify-space-between px-4 pt-4">
            <div>
                <h1 class="mobile-home__title">
                    My Tasks
                </h1>
                <div class="text-caption text-secondary">
                    {{ dateStr }}
                </div>
            </div>
            <v-btn
                to="/account"
                icon
                variant="flat"
                color="primary"
                size="40"
                :aria-label="`Account (${displayName})`"
                data-testid="home-avatar"
            >
                <span class="font-weight-bold">{{ initials }}</span>
            </v-btn>
        </div>

        <!-- Search -->
        <div class="px-4 pt-3 pb-4">
            <NuxtLink
                to="/search"
                class="mobile-home__search"
                data-testid="home-search"
            >
                <v-icon size="20">
                    mdi-magnify
                </v-icon>
                Search
            </NuxtLink>
        </div>

        <!-- Sheet: tiles, selected section, lists -->
        <div class="mobile-home__sheet">
            <div class="mobile-home__tiles pa-4">
                <button
                    v-for="tile in tiles"
                    :key="tile.key"
                    type="button"
                    class="tile"
                    :class="{ 'tile--selected': selected === tile.key, 'tile--alert': tile.key === 'overdue' && tile.count }"
                    :style="{
                        '--tile-accent': `rgb(var(--v-theme-${tile.color}))`,
                        '--tile-on-accent': `rgb(var(--v-theme-on-${tile.color}))`,
                    }"
                    :aria-pressed="selected === tile.key"
                    :data-testid="`home-tile-${tile.key}`"
                    @click="selected = tile.key"
                >
                    <span class="tile__top">
                        <span class="tile__icon">
                            <v-icon size="18">
                                {{ tile.icon }}
                            </v-icon>
                        </span>
                        <span
                            class="tile__count"
                            data-testid="home-tile-count"
                        >{{ tile.count }}</span>
                    </span>
                    <span class="tile__label">{{ tile.label }}</span>
                </button>
            </div>

            <!-- Todos for the selected tile -->
            <section
                class="px-4 pb-2"
                :aria-label="selectedTile.label"
                data-testid="home-selected-section"
            >
                <h2 class="mobile-home__section-title mb-2">
                    {{ selectedTile.label }}
                </h2>
                <template v-if="selected === 'today'">
                    <TodoNew class="mb-2" />
                    <HomePageToday />
                </template>
                <HomePageOverDue v-else-if="selected === 'overdue'" />
                <HomePageTodoList
                    v-else-if="selected === 'recent'"
                    :todos="listsStore.recentTodos"
                    group-by-status
                    show-due-dates
                />
                <HomePageTodayClosed v-else />
            </section>

            <v-divider class="my-3" />

            <!-- My Lists -->
            <section
                aria-label="My lists"
                data-testid="home-lists"
            >
                <div class="d-flex align-center justify-space-between px-4">
                    <h2 class="mobile-home__section-title">
                        My Lists
                    </h2>
                    <v-btn
                        icon="mdi-plus"
                        variant="text"
                        size="40"
                        aria-label="New list"
                        data-testid="home-new-list"
                        @click="newList"
                    />
                </div>
                <v-list
                    class="bg-transparent px-2 py-0"
                    density="comfortable"
                >
                    <v-list-item
                        v-for="list in listsStore.lists"
                        :key="list.id"
                        :to="`/list/${list.id}`"
                        rounded="lg"
                        data-testid="home-list-row"
                    >
                        <template #prepend>
                            <v-icon
                                color="secondary"
                                size="20"
                            >
                                {{ list.icon || 'mdi-format-list-checks' }}
                            </v-icon>
                        </template>
                        <v-list-item-title class="font-weight-medium">
                            {{ list.name }}
                        </v-list-item-title>
                        <template #append>
                            <span
                                class="text-body-2 text-secondary font-weight-medium"
                                data-testid="home-list-count"
                            >
                                {{ list.openCount ?? '' }}
                            </span>
                        </template>
                    </v-list-item>
                </v-list>
                <p
                    v-if="!listsStore.lists.length"
                    class="text-body-2 text-secondary px-4"
                >
                    No lists yet. Tap + to make one.
                </p>
            </section>
        </div>
    </div>
</template>

<style scoped>
.mobile-home__title {
    margin: 0;
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 28px;
    letter-spacing: -0.02em;
    color: rgb(var(--v-theme-on-surface));
}

.mobile-home__search {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 48px;
    padding: 0 16px;
    border-radius: 14px;
    background: rgba(var(--v-theme-secondary), 0.1);
    color: rgb(var(--v-theme-secondary));
    font-size: 16px;
    text-decoration: none;
}

.mobile-home__sheet {
    background: rgb(var(--v-theme-surface));
    border-radius: 24px 24px 0 0;
    min-height: 60vh;
}

.mobile-home__tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.mobile-home__section-title {
    margin: 0;
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 18px;
    color: rgb(var(--v-theme-on-surface));
}

.tile {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    min-height: 92px;
    border: 1.5px solid transparent;
    border-radius: 16px;
    text-align: left;
    cursor: pointer;
    background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--tile-accent) 10%, rgb(var(--v-theme-surface))),
        rgba(var(--v-theme-secondary), 0.05)
    );
    color: rgb(var(--v-theme-on-surface));
}

.tile--selected {
    border-color: var(--tile-accent);
}

.tile:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}

.tile__top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
}

.tile__icon {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--tile-accent);
    color: var(--tile-on-accent);
}

.tile__count {
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 24px;
    line-height: 1;
}

.tile__label {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 17px;
}

.tile--alert .tile__count,
.tile--alert .tile__label {
    color: rgb(var(--v-theme-error));
}
</style>
