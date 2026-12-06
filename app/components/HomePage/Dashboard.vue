<script setup lang="ts">
const listsStore = useListsStore();
const dialog = useDialog();
const saveTodo = ref(false);
const { isTodoClosed } = useTodoStatus();
const { user } = useCurrentUser();

const todayCount = computed(
    () => listsStore.todaysTodos.filter(todo => !isTodoClosed(todo.status)).length,
);
const doneCount = computed(
    () => listsStore.todaysTodos.filter(todo => isTodoClosed(todo.status)).length,
);

const greetingWord = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
});

const displayName = computed(() => {
    const meta = user.value?.user_metadata as Record<string, string> | undefined;
    const name = meta?.full_name || meta?.name;
    if (name) return name.split(' ')[0];
    return user.value?.email?.split('@')[0] || 'there';
});

const dateSubtitle = computed(() => {
    const d = new Date();
    const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
    return d.toLocaleDateString('en-GB', opts) + ' · here\'s where things stand.';
});

onBeforeMount(() => {
    listsStore.getTodaysTodos();
});
</script>

<template>
    <div class="dash-page">
        <div class="dash-inner">
            <!-- Greeting -->
            <div>
                <h1 class="dash-h1">
                    {{ greetingWord }}, {{ displayName }}
                </h1>
                <p class="dash-sub">
                    {{ dateSubtitle }}
                </p>
            </div>

            <!-- Stat row: each card jumps to its column (or to all lists) -->
            <div class="stat-row">
                <AppStatCard
                    :value="listsStore.openOverdueTodos.length"
                    label="Overdue"
                    icon="mdi-clock-alert-outline"
                    color="error"
                    :to="{ hash: '#overdue' }"
                />
                <AppStatCard
                    :value="todayCount"
                    label="Due today"
                    icon="mdi-calendar-today"
                    color="primary"
                    deep
                    :to="{ hash: '#today' }"
                />
                <AppStatCard
                    :value="doneCount"
                    label="Done today"
                    icon="mdi-check-circle-outline"
                    color="success"
                    :to="{ hash: '#done-today' }"
                />
                <AppStatCard
                    :value="listsStore.lists.length"
                    label="Lists"
                    icon="mdi-format-list-bulleted"
                    color="secondary"
                    to="/lists"
                />
            </div>

            <!-- Board row -->
            <div class="board-row">
                <HomePageColumn
                    id="overdue"
                    title="Overdue"
                    icon="mdi-clock-alert-outline"
                    color="error"
                    :count="listsStore.openOverdueTodos.length"
                >
                    <HomePageOverDue />
                </HomePageColumn>

                <HomePageColumn
                    id="today"
                    title="Today"
                    icon="mdi-calendar-today"
                    color="primary"
                    deep
                    :count="todayCount"
                >
                    <template #top>
                        <div class="today-new-todo">
                            <TodoNew
                                :save-todo="saveTodo"
                                @add-todo="
                                    dialog.open = false;
                                    saveTodo = false;
                                "
                            />
                        </div>
                    </template>
                    <HomePageToday />
                </HomePageColumn>

                <HomePageColumn
                    id="done-today"
                    title="Done today"
                    icon="mdi-check-circle-outline"
                    color="success"
                    :count="doneCount"
                >
                    <div
                        v-if="doneCount === 0"
                        class="done-empty"
                    >
                        <div class="done-empty-icon">
                            <v-icon
                                color="success"
                                :size="26"
                            >
                                mdi-check
                            </v-icon>
                        </div>
                        <div class="done-empty-title">
                            All caught up
                        </div>
                        <div class="done-empty-body">
                            Nothing closed yet today. Finished tasks will show up here.
                        </div>
                    </div>
                    <HomePageTodayClosed v-else />
                </HomePageColumn>
            </div>

            <!-- Recent section (replaces My Lists) -->
            <HomePageRecent />
        </div>
    </div>
</template>

<style scoped>
.dash-page {
    padding: 26px 30px 40px;
    /* A touch darker than the theme background so the white cards lift off it. */
    background: color-mix(in srgb, rgb(var(--v-theme-background)) 95%, rgb(var(--v-theme-secondary)));
    min-height: 100%;
}

.dash-inner {
    max-width: 1340px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.dash-h1 {
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 26px;
    color: rgb(var(--v-theme-on-surface));
    letter-spacing: -0.02em;
    margin: 0;
    line-height: 1.2;
}

.dash-sub {
    font-size: 14px;
    color: rgb(var(--v-theme-secondary));
    margin: 5px 0 0;
}

.stat-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 16px;
}

.board-row {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: stretch;
}

.today-new-todo {
    padding: 12px 14px 4px;
}

.done-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    min-height: 240px;
    padding: 0 28px;
}

.done-empty-icon {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: color-mix(in srgb, rgb(var(--v-theme-success)) 11%, rgb(var(--v-theme-surface)));
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 14px;
}

.done-empty-title {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 16px;
    color: rgb(var(--v-theme-on-surface));
    margin-bottom: 5px;
}

.done-empty-body {
    font-size: 13px;
    color: rgb(var(--v-theme-secondary));
    line-height: 1.5;
    max-width: 240px;
}
</style>
