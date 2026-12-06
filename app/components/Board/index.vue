<script setup lang="ts">
const statusStore = useSettingsStore();
const listsStore = useListsStore();

// Collapsed columns are remembered per list.
const storageKey = computed(() => `board-collapsed-${listsStore.currentList?.id ?? 'none'}`);
const collapsed = ref<string[]>([]);

function load() {
    try {
        collapsed.value = JSON.parse(localStorage.getItem(storageKey.value) ?? '[]');
    }
    catch {
        collapsed.value = [];
    }
}

onMounted(load);
watch(storageKey, load);

function toggle(name: string) {
    collapsed.value = collapsed.value.includes(name)
        ? collapsed.value.filter(n => n !== name)
        : [...collapsed.value, name];
    localStorage.setItem(storageKey.value, JSON.stringify(collapsed.value));
}
</script>

<template>
    <div
        class="board"
        data-testid="board"
    >
        <BoardColumn
            v-for="status in statusStore.statuses"
            :key="status.name"
            :status="status"
            :collapsed="collapsed.includes(status.name)"
            @toggle-collapse="toggle(status.name)"
        />
    </div>
</template>

<style scoped>
.board {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    overflow-x: auto;
    padding: 2px 0 16px;
    scroll-snap-type: x mandatory;
    -webkit-overflow-scrolling: touch;
}
</style>
