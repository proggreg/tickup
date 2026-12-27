<script setup lang="ts">
const listsStore = useListsStore();
const { statuses } = useSettingsStore();
const hasGithub = await useHasGithub();
const hasVercel = await useHasVercel();
const { mainWidth } = defineProps<{ mainWidth?: string }>();

// The title font (Manrope) loads via a `font-display: swap` Google Fonts
// link, so it can swap in after the textarea's auto-grow height was
// already calculated from fallback-font metrics - remount once fonts are
// ready so auto-grow recalculates against the final font.
const titleFontsReadyKey = ref('loading');
onMounted(() => {
    document.fonts?.ready
        ?.then(() => {
            titleFontsReadyKey.value = 'ready';
            measureDescOverflow();
        })
        .catch(() => {});
});

// Description grows with its content. Very long descriptions are capped at
// DESC_COLLAPSED_ROWS until the user expands them (or focuses the field to edit).
const DESC_COLLAPSED_ROWS = 15;
// Fade the last lines of a collapsed description to hint that there is more.
const DESC_FADE_STYLE = {
    maskImage: 'linear-gradient(to bottom, #000 75%, transparent)',
    WebkitMaskImage: 'linear-gradient(to bottom, #000 75%, transparent)',
};
const descField = ref<{ $el: HTMLElement } | null>(null);
const descExpanded = ref(false);
const descIsLong = ref(false);
const descTextarea = computed(
    () =>
        descField.value?.$el.querySelector<HTMLTextAreaElement>(
            'textarea:not(.v-textarea__sizer)',
        ) ?? null,
);

// Vuetify recalculates the auto-grow height over a couple of ticks, so measure
// on the next frame once the field has its final height. scrollHeight is the
// full content height whether or not the field is currently capped.
function measureDescOverflow() {
    requestAnimationFrame(() => {
        const el = descTextarea.value;
        if (!el) return;
        const style = getComputedStyle(el);
        const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
        const contentRows = (el.scrollHeight - padding) / lineHeight;
        descIsLong.value = contentRows > DESC_COLLAPSED_ROWS + 0.5;
    });
}

watch(() => [listsStore.currentTodo.desc, descExpanded.value], measureDescOverflow, {
    flush: 'post',
});
useResizeObserver(descTextarea, measureDescOverflow);

watch(
    () => listsStore.currentTodo.id,
    () => {
        descExpanded.value = false;
    },
);

function updateName() {
    if (listsStore.currentTodo.name) {
        listsStore.updateTodo(listsStore.currentTodo);
    }
}

const currentStatus = computed(
    () => statuses.find((s) => s.name === listsStore.currentTodo.status) ?? statuses[0],
);

function setStatus(status: Status) {
    listsStore.currentTodo.status = status.name;
    listsStore.updateTodo(listsStore.currentTodo);
}

const today = new Date();
today.setHours(0, 0, 0, 0);

const isOverdue = computed(() => {
    if (!listsStore.currentTodo.dueDate) return false;
    const d = new Date(listsStore.currentTodo.dueDate);
    d.setHours(0, 0, 0, 0);
    return d < today && listsStore.currentTodo.status !== 'Closed';
});

const statusTextColor = computed(() => readableTextOn(currentStatus.value?.color ?? ''));

function updateDate(changed: 'startDate' | 'dueDate', newDate: Date | null) {
    const { startDate, dueDate } = listsStore.currentTodo;
    Object.assign(
        listsStore.currentTodo,
        alignTaskDates({ startDate, dueDate, [changed]: newDate?.toISOString() ?? null }, changed),
    );
    listsStore.updateTodo(listsStore.currentTodo);
}
</script>

<template>
    <div class="todo-detail d-flex flex-column ga-3" :class="{ 'todo-detail--panel': mainWidth }">
        <!-- Header card: title, properties, description -->
        <section class="detail-card">
            <v-textarea
                :key="titleFontsReadyKey"
                v-model="listsStore.currentTodo.name"
                class="title-input"
                data-testid="todo-detail-title"
                variant="plain"
                density="compact"
                :rows="1"
                auto-grow
                hide-details
                @blur="updateName"
            />

            <!-- Properties as a row of chips -->
            <div
                class="prop-chips d-flex flex-wrap align-center ga-2 mt-2"
                data-testid="todo-properties"
            >
                <v-menu>
                    <template #activator="{ props }">
                        <button
                            v-bind="props"
                            type="button"
                            class="status-chip"
                            :style="{ background: currentStatus?.color, color: statusTextColor }"
                            :aria-label="`Status: ${listsStore.currentTodo.status}`"
                            data-testid="todo-status-chip"
                        >
                            <v-icon size="16">
                                {{ statusIcon(listsStore.currentTodo.status) }}
                            </v-icon>
                            {{ listsStore.currentTodo.status }}
                            <v-icon size="16" class="status-chip__chevron">
                                mdi-chevron-down
                            </v-icon>
                        </button>
                    </template>
                    <v-list density="compact" min-width="180">
                        <v-list-item
                            v-for="s in statuses"
                            :key="s.name"
                            :title="s.name"
                            :active="s.name === listsStore.currentTodo.status"
                            @click="setStatus(s)"
                        >
                            <template #prepend>
                                <v-icon :color="s.color" size="18" class="me-n2">
                                    {{ statusIcon(s.name) }}
                                </v-icon>
                            </template>
                        </v-list-item>
                    </v-list>
                </v-menu>

                <div class="prop-chip" data-testid="todo-priority-chip">
                    <TodoPriority show-label />
                </div>

                <div class="prop-chip" data-testid="todo-type-chip">
                    <TodoType />
                </div>

                <div class="prop-chip prop-chip--date" data-testid="todo-start-chip">
                    <v-icon size="15"> mdi-calendar-start </v-icon>
                    <AppDueDate
                        kind="start"
                        :todo="listsStore.currentTodo"
                        :todo-due-date="listsStore.currentTodo.startDate"
                        :show-detail="true"
                        @set-date="updateDate('startDate', $event)"
                    />
                </div>

                <div
                    class="prop-chip prop-chip--date"
                    :class="{ 'prop-chip--overdue': isOverdue }"
                    data-testid="todo-due-chip"
                >
                    <v-icon size="15">
                        {{ isOverdue ? 'mdi-calendar-alert' : 'mdi-calendar-blank-outline' }}
                    </v-icon>
                    <AppDueDate
                        :todo="listsStore.currentTodo"
                        :todo-due-date="listsStore.currentTodo.dueDate"
                        :show-detail="true"
                        @set-date="updateDate('dueDate', $event)"
                    />
                </div>

                <div v-if="hasGithub" class="prop-chip prop-chip--icon">
                    <GithubButton :todo="listsStore.currentTodo" />
                </div>
                <div v-if="hasVercel" class="prop-chip prop-chip--icon">
                    <VercelButton :todo="listsStore.currentTodo" />
                </div>
            </div>

            <!-- Description -->
            <div class="desc mt-4">
                <v-textarea
                    ref="descField"
                    v-model="listsStore.currentTodo.desc"
                    data-testid="todo-description"
                    placeholder="Add a description…"
                    variant="plain"
                    density="compact"
                    :rows="2"
                    :max-rows="descExpanded ? undefined : DESC_COLLAPSED_ROWS"
                    :style="descIsLong && !descExpanded ? DESC_FADE_STYLE : undefined"
                    auto-grow
                    hide-details
                    @focus="descExpanded = true"
                    @input="listsStore.debounceUpdateTodo(listsStore.currentTodo)"
                    @blur="listsStore.updateTodo(listsStore.currentTodo)"
                />
                <!-- Collapsed: an "Expand" pill sits over the faded last lines. -->
                <div
                    v-if="descIsLong"
                    class="d-flex justify-center"
                    :class="{ 'desc__toggle--over': !descExpanded }"
                >
                    <button
                        type="button"
                        class="desc__toggle"
                        data-testid="todo-description-toggle"
                        :aria-expanded="descExpanded"
                        @click="descExpanded = !descExpanded"
                    >
                        {{ descExpanded ? 'Collapse' : 'Expand' }}
                    </button>
                </div>
            </div>
        </section>

        <section class="detail-card">
            <SubtaskItems />
        </section>

        <section class="detail-card">
            <TodoLinks />
        </section>
    </div>
</template>

<style scoped>
.todo-detail {
    width: 100%;
    max-width: 820px;
    margin: 0 auto;
    padding-bottom: 40px;
}

.todo-detail--panel {
    max-width: none;
    padding: 12px;
}

.detail-card {
    background: rgb(var(--v-theme-surface));
    border-radius: 16px;
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    padding: 16px 20px;
}

@media (max-width: 599.98px) {
    .detail-card {
        padding: 14px 16px;
    }
}

/* Title */
.title-input :deep(textarea) {
    font-family: 'Manrope', sans-serif;
    font-size: 1.625rem;
    font-weight: 800;
    color: rgb(var(--v-theme-on-surface));
    line-height: 1.25;
    letter-spacing: -0.01em;
}

.title-input :deep(.v-field__input) {
    padding: 2px 0;
}

.title-input :deep(.v-field--focused) {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
    border-radius: 4px;
}

/* Property chips */
.status-chip,
.prop-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    border-radius: 10px;
    font-size: 0.875rem;
    font-weight: 600;
    white-space: nowrap;
}

.status-chip {
    padding: 0 8px 0 10px;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    font-size: 0.8125rem;
    transition: filter 0.15s;
}

.status-chip:hover {
    filter: brightness(0.95);
}

.status-chip:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}

.status-chip__chevron {
    opacity: 0.8;
}

.prop-chip {
    padding: 0 4px;
    background: rgb(var(--v-theme-surface-light));
    color: rgb(var(--v-theme-secondary));
}

.prop-chip--date {
    padding: 0 10px;
}

.prop-chip--icon {
    padding: 0;
}

.prop-chip :deep(.v-btn) {
    height: 32px !important;
    border-radius: 10px;
    font-weight: 600;
    letter-spacing: normal;
}

.prop-chip :deep(.due-row) {
    font: inherit;
    color: inherit;
    padding: 0;
}

.prop-chip--overdue {
    background: color-mix(in srgb, rgb(var(--v-theme-error)) 12%, transparent);
    color: rgb(var(--v-theme-error));
}

.prop-chip--overdue :deep(.due-row) {
    color: rgb(var(--v-theme-error)) !important;
}

/* Description */
.desc :deep(textarea) {
    font-size: 1rem;
    line-height: 1.6;
    color: rgb(var(--v-theme-on-surface));
}

.desc__toggle--over {
    margin-top: -40px;
    position: relative;
}

.desc__toggle {
    padding: 6px 16px;
    border-radius: 10px;
    border: 1px solid rgba(var(--v-border-color), 0.24);
    background: rgb(var(--v-theme-surface));
    box-shadow: 0 2px 10px rgba(var(--v-theme-on-surface), 0.08);
    font-weight: 600;
    font-size: 0.9375rem;
    color: rgb(var(--v-theme-on-surface));
    cursor: pointer;
}

.desc__toggle:hover {
    background: rgb(var(--v-theme-surface-light));
}

.desc__toggle:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}
</style>
