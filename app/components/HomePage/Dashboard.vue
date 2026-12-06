<script setup lang="ts">
const listsStore = useListsStore();
const dialog = useDialog();
const saveTodo = ref(false);
const { isTodoClosed } = useTodoStatus();
const { user } = useCurrentUser();

const todayCount = computed(
    () => listsStore.todaysTodos.filter((todo) => !isTodoClosed(todo.status)).length,
);
const doneCount = computed(
    () => listsStore.todaysTodos.filter((todo) => isTodoClosed(todo.status)).length,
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
    return d.toLocaleDateString('en-GB', opts) + " · here's where things stand.";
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
                <h1 class="dash-h1">{{ greetingWord }}, {{ displayName }}</h1>
                <p class="dash-sub">
                    {{ dateSubtitle }}
                </p>
            </div>

            <!-- Stat row -->
            <div class="stat-row">
                <AppStatCard
                    :value="listsStore.openOverdueTodos.length"
                    label="Overdue"
                    icon="mdi-clock-alert-outline"
                    color="error"
                />
                <AppStatCard
                    :value="todayCount"
                    label="Due today"
                    icon="mdi-calendar-today"
                    color="primary"
                    deep
                />
                <AppStatCard
                    :value="doneCount"
                    label="Done today"
                    icon="mdi-check-circle-outline"
                    color="success"
                />
                <AppStatCard
                    :value="listsStore.lists.length"
                    label="Lists"
                    icon="mdi-format-list-bulleted"
                    color="secondary"
                />
            </div>

            <!-- Board row -->
            <div class="board-row">
                <!-- Overdue column -->
                <div class="col-card">
                    <div class="col-header">
                        <div
                            class="icon-tile-sm"
                            style="background: color-mix(in srgb, rgb(var(--v-theme-error)) 9%, #ffffff)"
                        >
                            <v-icon color="error" :size="16"> mdi-clock-alert-outline </v-icon>
                        </div>
                        <span class="col-title">Overdue</span>
                        <span
                            v-if="listsStore.openOverdueTodos.length"
                            class="count-pill"
                            style="
                                color: rgb(var(--v-theme-error));
                                background: color-mix(in srgb, rgb(var(--v-theme-error)) 9%, #ffffff);
                            "
                        >
                            {{ listsStore.openOverdueTodos.length }}
                        </span>
                    </div>
                    <v-divider />
                    <div class="col-body">
                        <HomePageOverDue />
                    </div>
                </div>

                <!-- Today column -->
                <div class="col-card">
                    <div class="col-header">
                        <div
                            class="icon-tile-sm"
                            style="background: color-mix(in srgb, rgb(var(--v-theme-primary)) 11%, #ffffff)"
                        >
                            <v-icon
                                style="color: color-mix(in srgb, rgb(var(--v-theme-primary)) 78%, #1a2230)"
                                :size="16"
                            >
                                mdi-calendar-today
                            </v-icon>
                        </div>
                        <span class="col-title">Today</span>
                        <span
                            v-if="todayCount"
                            class="count-pill"
                            style="
                                color: color-mix(in srgb, rgb(var(--v-theme-primary)) 78%, #1a2230);
                                background: color-mix(in srgb, rgb(var(--v-theme-primary)) 11%, #ffffff);
                            "
                        >
                            {{ todayCount }}
                        </span>
                    </div>
                    <v-divider />
                    <div class="today-new-todo">
                        <TodoNew
                            :save-todo="saveTodo"
                            @add-todo="
                                dialog.open = false;
                                saveTodo = false;
                            "
                        />
                    </div>
                    <div class="col-body">
                        <HomePageToday />
                    </div>
                </div>

                <!-- Done today column -->
                <div class="col-card">
                    <div class="col-header">
                        <div
                            class="icon-tile-sm"
                            style="background: color-mix(in srgb, rgb(var(--v-theme-success)) 11%, #ffffff)"
                        >
                            <v-icon color="success" :size="16"> mdi-check-circle-outline </v-icon>
                        </div>
                        <span class="col-title">Done Today</span>
                        <span
                            v-if="doneCount"
                            class="count-pill"
                            style="
                                color: rgb(var(--v-theme-success));
                                background: color-mix(in srgb, rgb(var(--v-theme-success)) 11%, #ffffff);
                            "
                        >
                            {{ doneCount }}
                        </span>
                    </div>
                    <v-divider />
                    <div class="col-body">
                        <div v-if="doneCount === 0" class="done-empty">
                            <div class="done-empty-icon">
                                <v-icon color="success" :size="26"> mdi-check </v-icon>
                            </div>
                            <div class="done-empty-title">All caught up</div>
                            <div class="done-empty-body">
                                Nothing closed yet today. Finished tasks will show up here.
                            </div>
                        </div>
                        <HomePageTodayClosed v-else />
                    </div>
                </div>
            </div>

            <!-- Recent section (replaces My Lists) -->
            <HomePageRecent />
        </div>
    </div>
</template>

<style scoped>
.dash-page {
    padding: 26px 30px 40px;
    background: #eef2f6;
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
    color: rgba(var(--v-theme-on-surface), 0.62);
    margin: 5px 0 0;
}

.stat-row {
    display: flex;
    gap: 16px;
}




.icon-tile-sm {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}



.board-row {
    display: flex;
    gap: 16px;
    align-items: stretch;
}

.col-card {
    flex: 1;
    min-width: 0;
    background: #ffffff;
    border: 1px solid rgba(var(--v-theme-secondary), 0.16);
    border-radius: 18px;
    box-shadow:
        0 1px 2px rgba(var(--v-theme-on-surface), 0.04),
        0 8px 28px rgba(var(--v-theme-on-surface), 0.06);
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.col-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 15px 18px 13px;
}

.col-title {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 15.5px;
    color: rgb(var(--v-theme-on-surface));
}

.count-pill {
    margin-left: auto;
    font-size: 12px;
    font-weight: 700;
    padding: 2px 9px;
    border-radius: 10px;
}

.today-new-todo {
    padding: 12px 14px 4px;
}

.col-body {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    max-height: 430px;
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
    background: color-mix(in srgb, rgb(var(--v-theme-success)) 11%, #ffffff);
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
    color: rgba(var(--v-theme-on-surface), 0.62);
    line-height: 1.5;
    max-width: 240px;
}
</style>
