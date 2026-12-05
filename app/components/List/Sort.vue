<script setup lang="ts">
const store = useListsStore();
const { sortOptions } = storeToRefs(useSettingsStore());
const selectedSort = ref<SortValue | null>(null);
const sortDirection = ref('ascending');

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
function defaultDirection(sort: SortValue | null) {
    return sort === 'priority' ? 'descending' : 'ascending';
}

// Start each list on its saved default sort
watch(
    () => store.currentList,
    (list) => {
        selectedSort.value = list?.defaultSort ?? null;
        sortDirection.value = defaultDirection(selectedSort.value);
        applySort();
    },
    { immediate: true },
);

watch(selectedSort, (sort) => {
    sortDirection.value = defaultDirection(sort);
});

watch([selectedSort, sortDirection], applySort);
const icon = computed(() => (sortDirection.value === 'ascending' ? 'mdi-arrow-up' : 'mdi-arrow-down'));
function changeIcon() {
    sortDirection.value = sortDirection.value === 'ascending' ? 'descending' : 'ascending';
}
</script>

<template>
    <v-row>
        <v-col>
            <v-select
                v-model="selectedSort"
                data-testid="list-sort-select"
                :items="sortOptions"
                item-title="text"
                item-value="value"
                label="Sort By"
                outlined
            />
        </v-col>
        <v-col>
            <v-btn
                :icon="icon"
                data-testid="list-sort-direction"
                :aria-label="`Sort ${sortDirection}`"
                @click="changeIcon"
            />
        </v-col>
    </v-row>
</template>
