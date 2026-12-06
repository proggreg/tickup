<script setup lang="ts">
const listsStore = useListsStore();

onBeforeMount(() => {
    listsStore.getOverdueTodos();
});
</script>

<!-- Renders all of overdueTodos so a todo ticked here shows under "Closed";
     counts use the openOverdueTodos getter instead. -->
<template>
    <HomePageTodoList
        :todos="listsStore.overdueTodos"
        :group-by-status="true"
        :show-due-dates="true"
    />
</template>
