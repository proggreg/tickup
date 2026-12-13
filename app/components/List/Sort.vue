<script setup lang="ts">
type Direction = 'ascending' | 'descending';

const store = useListsStore();
const { sortOptions } = storeToRefs(useSettingsStore());
// Phones get a bottom sheet; tablets and up get a menu anchored to the chip.
const { smAndDown: mobile } = useDisplay();

const selectedSort = ref<SortValue>('default');
const sortDirection = ref<Direction>('ascending');
const open = ref(false);
// One open state, shown as a menu on larger screens or a sheet on phones, never both.
const menuOpen = computed({
    get: () => open.value && !mobile.value,
    set: (v: boolean) => { open.value = v; },
});
const sheetOpen = computed({
    get: () => open.value && mobile.value,
    set: (v: boolean) => { open.value = v; },
});

function applySort() {
    if (selectedSort.value === 'priority') {
        store.sortByPriority(sortDirection.value);
    }
    else if (selectedSort.value === 'dueDate') {
        store.sortByDate(sortDirection.value);
    }
    else {
        store.sortByOrder();
    }
}

// Priority reads best high-first, so it starts descending; other sorts start ascending.
function defaultDirection(sort: SortValue): Direction {
    return sort === 'priority' ? 'descending' : 'ascending';
}

// Start each list on its saved default sort
watch(
    () => store.currentList,
    (list) => {
        selectedSort.value = list?.defaultSort ?? 'default';
        sortDirection.value = defaultDirection(selectedSort.value);
        applySort();
    },
    { immediate: true },
);

watch([selectedSort, sortDirection], applySort);

// Direction labels that say what the order means for each field.
const directionLabels: Partial<Record<SortValue, Record<Direction, string>>> = {
    priority: { descending: 'High → Low', ascending: 'Low → High' },
    dueDate: { ascending: 'Soonest first', descending: 'Latest first' },
};

const directions = computed(() => {
    const labels = directionLabels[selectedSort.value];
    if (!labels) return [];
    const order: Direction[] = selectedSort.value === 'priority'
        ? ['descending', 'ascending']
        : ['ascending', 'descending'];
    return order.map(value => ({ value, label: labels[value] }));
});

const isSorted = computed(() => selectedSort.value !== 'default');
const activeLabel = computed(
    () => sortOptions.value.find(o => o.value === selectedSort.value)?.text ?? 'Sort',
);
const directionIcon = computed(() =>
    sortDirection.value === 'ascending' ? 'mdi-arrow-up' : 'mdi-arrow-down',
);
const chipLabel = computed(() => {
    if (!isSorted.value) return 'Sort';
    const dir = directions.value.find(d => d.value === sortDirection.value)?.label;
    return dir ? `Sorted by ${activeLabel.value}, ${dir}` : `Sorted by ${activeLabel.value}`;
});

function chooseSort(value: SortValue) {
    if (value !== selectedSort.value) {
        selectedSort.value = value;
        sortDirection.value = defaultDirection(value);
    }
    // Picking a field on desktop closes the menu; the sheet stays open so the
    // direction can be chosen too.
    if (!mobile.value) open.value = false;
}

function chooseDirection(value: Direction) {
    sortDirection.value = value;
    open.value = false;
}

function reset() {
    chooseSort('default');
    open.value = false;
}
</script>

<template>
    <v-menu
        v-model="menuOpen"
        :disabled="mobile"
        location="bottom end"
        :close-on-content-click="false"
    >
        <template #activator="{ props: menuProps }">
            <button
                v-bind="menuProps"
                type="button"
                class="sort-chip d-inline-flex align-center ga-1 px-3"
                :class="{ 'sort-chip--active': isSorted }"
                :aria-label="chipLabel"
                aria-haspopup="true"
                :aria-expanded="open"
                data-testid="list-sort-chip"
                @click="mobile && (open = true)"
            >
                <v-icon size="16">
                    mdi-sort
                </v-icon>
                <span class="text-no-wrap">{{ isSorted ? activeLabel : 'Sort' }}</span>
                <v-icon
                    v-if="isSorted && directions.length"
                    size="14"
                    data-testid="list-sort-chip-direction"
                >
                    {{ directionIcon }}
                </v-icon>
            </button>
        </template>

        <!-- Desktop: compact menu -->
        <v-card
            min-width="220"
            rounded="lg"
            class="py-1"
            data-testid="list-sort-menu"
        >
            <v-list
                density="compact"
                role="menu"
                aria-label="Sort by"
            >
                <v-list-subheader>Sort by</v-list-subheader>
                <v-list-item
                    v-for="option in sortOptions"
                    :key="option.value"
                    role="menuitemradio"
                    :aria-checked="selectedSort === option.value"
                    :title="option.text"
                    :data-testid="`list-sort-option-${option.value}`"
                    @click="chooseSort(option.value)"
                >
                    <template #append>
                        <v-icon
                            v-if="selectedSort === option.value"
                            size="18"
                            color="primary"
                        >
                            mdi-check
                        </v-icon>
                    </template>
                </v-list-item>
                <template v-if="directions.length">
                    <v-divider class="my-1" />
                    <v-list-subheader>Order</v-list-subheader>
                    <v-list-item
                        v-for="d in directions"
                        :key="d.value"
                        role="menuitemradio"
                        :aria-checked="sortDirection === d.value"
                        :title="d.label"
                        :data-testid="`list-sort-direction-${d.value}`"
                        @click="chooseDirection(d.value)"
                    >
                        <template #append>
                            <v-icon
                                v-if="sortDirection === d.value"
                                size="18"
                                color="primary"
                            >
                                mdi-check
                            </v-icon>
                        </template>
                    </v-list-item>
                </template>
                <template v-if="isSorted">
                    <v-divider class="my-1" />
                    <v-list-item
                        title="Reset"
                        prepend-icon="mdi-restore"
                        role="menuitem"
                        data-testid="list-sort-reset"
                        @click="reset"
                    />
                </template>
            </v-list>
        </v-card>
    </v-menu>

    <!-- Mobile: bottom sheet with large tap targets -->
    <v-bottom-sheet
        v-if="mobile"
        v-model="sheetOpen"
    >
        <v-card
            class="pb-4"
            rounded="t-xl"
            data-testid="list-sort-sheet"
        >
            <div class="d-flex justify-center pt-2 pb-1">
                <div class="sheet-handle" />
            </div>
            <div class="d-flex align-center px-5 pt-2 pb-1">
                <span class="text-subtitle-1 font-weight-bold">Sort by</span>
                <v-spacer />
                <v-btn
                    v-if="isSorted"
                    variant="text"
                    size="small"
                    color="primary"
                    data-testid="list-sort-reset"
                    @click="reset"
                >
                    Reset
                </v-btn>
            </div>
            <v-list
                role="radiogroup"
                aria-label="Sort by"
                class="py-0"
            >
                <v-list-item
                    v-for="option in sortOptions"
                    :key="option.value"
                    role="radio"
                    :aria-checked="selectedSort === option.value"
                    :title="option.text"
                    min-height="52"
                    class="px-5"
                    :data-testid="`list-sort-option-${option.value}`"
                    @click="chooseSort(option.value)"
                >
                    <template #append>
                        <v-icon
                            :color="selectedSort === option.value ? 'primary' : undefined"
                        >
                            {{ selectedSort === option.value ? 'mdi-radiobox-marked' : 'mdi-radiobox-blank' }}
                        </v-icon>
                    </template>
                </v-list-item>
            </v-list>
            <div
                v-if="directions.length"
                class="px-5 pt-3"
            >
                <div class="text-subtitle-2 font-weight-bold mb-2">
                    Order
                </div>
                <div
                    class="sheet-segment d-flex pa-1 rounded-lg"
                    role="radiogroup"
                    aria-label="Order"
                >
                    <button
                        v-for="d in directions"
                        :key="d.value"
                        type="button"
                        role="radio"
                        :aria-checked="sortDirection === d.value"
                        class="sheet-segment__btn flex-grow-1"
                        :class="{ 'sheet-segment__btn--active': sortDirection === d.value }"
                        :data-testid="`list-sort-direction-${d.value}`"
                        @click="chooseDirection(d.value)"
                    >
                        {{ d.label }}
                    </button>
                </div>
            </div>
            <div class="px-5 pt-4">
                <v-btn
                    block
                    variant="flat"
                    color="primary"
                    rounded="lg"
                    size="large"
                    data-testid="list-sort-done"
                    @click="open = false"
                >
                    Done
                </v-btn>
            </div>
        </v-card>
    </v-bottom-sheet>
</template>

<style scoped>
.sort-chip {
    height: 34px;
    border-radius: 999px;
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    background: rgb(var(--v-theme-surface));
    color: rgb(var(--v-theme-secondary));
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.sort-chip:hover {
    background: rgb(var(--v-theme-surface-light));
}

.sort-chip:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}

.sort-chip--active {
    background: rgb(var(--v-theme-primary-container));
    border-color: transparent;
    color: rgb(var(--v-theme-on-primary-container));
}

.sort-chip--active:hover {
    background: color-mix(in srgb, rgb(var(--v-theme-primary-container)) 85%, rgb(var(--v-theme-primary)));
}

.sheet-handle {
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: rgba(var(--v-border-color), 0.4);
}

.sheet-segment {
    background: rgb(var(--v-theme-surface-light));
    gap: 4px;
}

.sheet-segment__btn {
    min-height: 44px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    color: rgb(var(--v-theme-secondary));
}

.sheet-segment__btn--active {
    background: rgb(var(--v-theme-surface));
    color: rgb(var(--v-theme-on-surface));
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}
</style>
